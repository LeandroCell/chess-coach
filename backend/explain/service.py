"""Explain one move of an analysed game in words (roadmap phase 5, Erklärungsschicht).

Stockfish decides, the language model only words it: the prompt holds the engine facts
(explain/facts.py) and the answer is rejected if it names a move outside them
(explain/check.py). One retry tells the model which moves were not allowed. Answers are
stored per game, ply, provider and model, so the same explanation is never paid for twice.
"""

import re
from collections.abc import Iterator
from dataclasses import dataclass

from sqlalchemy.orm import Session

from db.models import Explanation, Game
from explain.check import unknown_moves, wrong_pieces
from explain.facts import MoveFacts, facts_text, move_facts
from explain.providers import Provider, ProviderUnavailable, stream_answer

ATTEMPTS = 2

# Answers of at most this many sentences are kept; anything beyond is cut off.
MAX_SENTENCES = 2

SYSTEM = """Du bist ein Schachtrainer und sagst einem Vereinsspieler kurz, was an einem Zug \
aus seiner eigenen Partie los war. Du bekommst Fakten, die die Engine Stockfish berechnet hat.

Regeln:
- Verwende ausschließlich diese Fakten. Rechne nicht selbst und erfinde keine Varianten.
- Nenne nur Züge, die in den Fakten stehen, genau in der angegebenen Schreibweise \
(englische Notation wie Nf3, exd5, O-O). Welche Figur zieht und was sie schlägt, steht in \
Klammern dahinter; übernimm das, statt die Notation selbst zu deuten.
- Höchstens zwei kurze Sätze, zusammen unter 35 Wörtern. Deutsch, per du, ohne \
Überschrift, ohne Aufzählung.
- Sofort zur Sache: Was passiert konkret (Figur hängt, Taktik übersehen, Material weg)? \
Und was war besser und warum, in einem Halbsatz?
- Keine Einleitung wie „Dieser Zug ist“ oder „Mit diesem Zug“, keine Prozentzahlen, \
keine Gewinnchancen, kein Lob als Füllwort, keine allgemeinen Ratschläge.
- War der Zug gut oder der beste, reicht ein Satz, der sagt, was er erreicht."""


class NotExplainable(ValueError):
    """The game has no finished analysis or no such move."""


class CheckFailed(RuntimeError):
    """The model kept naming moves that are not in the engine facts."""


@dataclass(frozen=True)
class Result:
    text: str
    provider: str
    model: str
    cached: bool


def facts_for(game: Game, ply: int) -> MoveFacts:
    analysis = game.analysis
    if analysis is None or analysis.status != "done":
        raise NotExplainable("analysis not finished")
    facts = move_facts(analysis.result, ply)
    if facts is None:
        raise NotExplainable(f"game has no move with ply {ply}")
    return facts


def explain_move(session: Session, game: Game, ply: int, provider: Provider) -> Result:
    """Cached explanation, or a new one from the provider (caller commits).

    Raises NotExplainable, ProviderUnavailable or CheckFailed.
    """
    facts = facts_for(game, ply)
    key = (game.id, ply, provider.name, provider.model)
    stored = session.get(Explanation, key)
    if stored is not None:
        return Result(stored.text, provider.name, provider.model, cached=True)

    prompt = first_prompt(facts)
    for _ in range(ATTEMPTS):
        text = provider.complete(SYSTEM, prompt)
        problems = check(text, facts)
        if problems is None:
            return store(session, game, ply, provider, shorten(text))
        prompt += problems
    raise CheckFailed("the explanation named moves outside the engine lines or wrong pieces")


def first_prompt(facts: MoveFacts) -> str:
    return f"Fakten:\n{facts_text(facts)}\n\nErkläre den gespielten Zug."


def check(text: str, facts: MoveFacts) -> str | None:
    """None if the text passes; else the hint for the next attempt."""
    wrong = unknown_moves(text, facts.allowed_moves)
    mixed_up = wrong_pieces(text)
    if not wrong and not mixed_up:
        return None
    hint = ""
    if wrong:
        hint += (
            f"\n\nDeine letzte Antwort nannte Züge, die nicht in den Fakten stehen: "
            f"{', '.join(wrong)}. Nenne nur Züge aus den Fakten."
        )
    if mixed_up:
        hint += (
            f"\n\nDeine letzte Antwort nannte bei {', '.join(mixed_up)} die falsche Figur. "
            f"Welche Figur zieht, steht in Klammern hinter dem Zug."
        )
    return hint


def shorten(text: str) -> str:
    """The first MAX_SENTENCES sentences: models do not always keep to the length."""
    return " ".join(split_all(text)[:MAX_SENTENCES])


def store(session: Session, game: Game, ply: int, provider: Provider, text: str) -> Result:
    session.add(
        Explanation(
            game_id=game.id, ply=ply, provider=provider.name, model=provider.model, text=text
        )
    )
    return Result(text, provider.name, provider.model, cached=False)


# A sentence ends at . ! or ? followed by white space, unless the word before is a move
# number ("1.", "3...") or a one-letter abbreviation ("z. B.").
_END = re.compile(r"[.!?]+\s+")
_NO_END = re.compile(r"(?:^|\s)(?:\d+\.+|\w\.)$")


def split_sentences(buffer: str) -> tuple[list[str], str]:
    """Complete sentences in the buffer and the rest that may still grow."""
    sentences = []
    start = 0
    for match in _END.finditer(buffer):
        candidate = buffer[start : match.end()].rstrip()
        if _NO_END.search(candidate):
            continue
        if candidate.strip():
            sentences.append(candidate.strip())
        start = match.end()
    return sentences, buffer[start:]


def explain_move_stream(
    session: Session, game: Game, ply: int, provider: Provider
) -> Iterator[tuple[str, object]]:
    """Events for a streamed explanation (caller commits after "done"):

    ("sentence", text): a sentence that passed the check; ("reset", None): the sentences
    so far are void, a corrected answer follows; ("done", Result); ("error", message).
    Each sentence is checked before it is sent: the checks only look at moves and the
    piece words right next to them, so a sentence can be judged on its own. Raises
    NotExplainable before the first event.
    """
    facts = facts_for(game, ply)
    stored = session.get(Explanation, (game.id, ply, provider.name, provider.model))
    if stored is not None:
        yield from (("sentence", sentence) for sentence in split_all(stored.text))
        yield "done", Result(stored.text, provider.name, provider.model, cached=True)
        return

    prompt = first_prompt(facts)
    sent: list[str] = []
    buffer = ""
    problems = None
    try:
        for piece in stream_answer(provider, SYSTEM, prompt):
            buffer += piece
            sentences, buffer = split_sentences(buffer)
            for sentence in sentences:
                problems = check(sentence, facts)
                if problems is not None:
                    break
                sent.append(sentence)
                yield "sentence", sentence
                if len(sent) == MAX_SENTENCES:
                    break
            if problems is not None or len(sent) == MAX_SENTENCES:
                buffer = ""  # the rest of the answer is not used
                break
        if problems is None and buffer.strip():
            problems = check(buffer.strip(), facts)
            if problems is None:
                sent.append(buffer.strip())
                yield "sentence", buffer.strip()
    except ProviderUnavailable as error:
        yield "error", str(error)
        return
    if problems is None and sent:
        yield "done", store(session, game, ply, provider, " ".join(sent))
        return

    # The streamed answer failed the check: the client drops what it has, and the
    # remaining attempts run as usual (with the hint), sent at once.
    yield "reset", None
    prompt += problems or ""
    try:
        for _ in range(ATTEMPTS - 1):
            text = provider.complete(SYSTEM, prompt)
            hint = check(text, facts)
            if hint is None:
                text = shorten(text)
                yield from (("sentence", sentence) for sentence in split_all(text))
                yield "done", store(session, game, ply, provider, text)
                return
            prompt += hint
    except ProviderUnavailable as error:
        yield "error", str(error)
        return
    yield "error", "the explanation named moves outside the engine lines or wrong pieces"


def split_all(text: str) -> list[str]:
    sentences, rest = split_sentences(text)
    return sentences + ([rest.strip()] if rest.strip() else [])


__all__ = [
    "CheckFailed",
    "NotExplainable",
    "ProviderUnavailable",
    "Result",
    "explain_move",
    "explain_move_stream",
]
