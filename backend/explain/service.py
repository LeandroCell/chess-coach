"""Explain one move of an analysed game in words (roadmap phase 5, Erklärungsschicht).

Stockfish decides, the language model only words it: the prompt holds the engine facts
(explain/facts.py) and the answer is rejected if it names a move outside them
(explain/check.py). One retry tells the model which moves were not allowed. Answers are
stored per game, ply, provider and model, so the same explanation is never paid for twice.
"""

from dataclasses import dataclass

from sqlalchemy.orm import Session

from db.models import Explanation, Game
from explain.check import unknown_moves, wrong_pieces
from explain.facts import MoveFacts, facts_text, move_facts
from explain.providers import Provider, ProviderUnavailable

ATTEMPTS = 2

SYSTEM = """Du bist ein freundlicher Schachtrainer und erklärst einem Vereinsspieler einen Zug \
aus seiner eigenen Partie. Du bekommst Fakten, die die Engine Stockfish berechnet hat.

Regeln:
- Verwende ausschließlich diese Fakten. Rechne nicht selbst und erfinde keine Varianten.
- Nenne nur Züge, die in den Fakten stehen, genau in der angegebenen Schreibweise \
(englische Notation wie Nf3, exd5, O-O). Welche Figur zieht und was sie schlägt, steht in \
Klammern dahinter; übernimm das, statt die Notation selbst zu deuten.
- Schreibe auf Deutsch, zwei bis vier Sätze, ohne Überschrift, ohne Aufzählung.
- Erkläre, warum der gespielte Zug gut oder schlecht war und was der bessere Plan gewesen wäre."""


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

    prompt = f"Fakten:\n{facts_text(facts)}\n\nErkläre den gespielten Zug."
    for _ in range(ATTEMPTS):
        text = provider.complete(SYSTEM, prompt)
        wrong = unknown_moves(text, facts.allowed_moves)
        mixed_up = wrong_pieces(text)
        if not wrong and not mixed_up:
            session.add(
                Explanation(
                    game_id=game.id,
                    ply=ply,
                    provider=provider.name,
                    model=provider.model,
                    text=text,
                )
            )
            return Result(text, provider.name, provider.model, cached=False)
        if wrong:
            prompt += (
                f"\n\nDeine letzte Antwort nannte Züge, die nicht in den Fakten stehen: "
                f"{', '.join(wrong)}. Nenne nur Züge aus den Fakten."
            )
        if mixed_up:
            prompt += (
                f"\n\nDeine letzte Antwort nannte bei {', '.join(mixed_up)} die falsche Figur. "
                f"Welche Figur zieht, steht in Klammern hinter dem Zug."
            )
    raise CheckFailed("the explanation named moves outside the engine lines or wrong pieces")


__all__ = ["CheckFailed", "NotExplainable", "ProviderUnavailable", "Result", "explain_move"]
