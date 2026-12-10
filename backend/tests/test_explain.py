import json
from dataclasses import dataclass, field

import anthropic
import httpx2
import pytest

from db.models import Explanation, Game, GameAnalysis
from explain.check import unknown_moves
from explain.facts import facts_text, move_facts
from explain.providers import (
    ClaudeProvider,
    OllamaProvider,
    ProviderUnavailable,
    configured_provider,
)
from explain.service import CheckFailed, NotExplainable, explain_move
from importer.store import store_games
from tests.test_api import load_fixture
from tests.test_store import raw_game

ANALYSIS = load_fixture("game-0001-analysis.json")
GAME_ID = "chesscom-live-1"


@dataclass
class FakeProvider:
    answers: list[str]
    name: str = "ollama"
    model: str = "fake"
    prompts: list[str] = field(default_factory=list)

    def complete(self, system: str, prompt: str) -> str:
        self.prompts.append(prompt)
        return self.answers.pop(0)


@pytest.fixture
def game(session) -> Game:
    store_games(session, [raw_game()])
    game = session.get(Game, GAME_ID)
    session.add(GameAnalysis(game=game, status="done", result=ANALYSIS))
    session.commit()
    return game


def test_only_moves_outside_the_facts_are_reported():
    allowed = {"Nf6", "d3", "Bc5", "Nd4", "O-O"}
    text = "Statt Nd4 war Nf6 besser, danach d3 und O-O. Das Feld e5 bleibt schwach. Qxf7# droht."

    assert unknown_moves(text, allowed) == ["Qxf7"]
    assert unknown_moves("Nach exd5 und Bb5+ ...", {"exd5", "Bb5+"}) == []


def test_facts_come_from_the_analysis():
    facts = move_facts(ANALYSIS, 6)  # 3...Nd4, an inaccuracy; Nf6 was best

    assert (facts.move_number, facts.color, facts.played) == (3, "black", "Nd4")
    assert facts.best == "Nf6"
    assert facts.classification == "inaccuracy"
    assert facts.best_line == ["Nf6", "d3", "Bc5"]
    assert {"Nd4", "Nf6", "d3", "Bc5"} <= facts.allowed_moves
    assert "Gespielter Zug: 3... Nd4" in facts_text(facts)
    assert move_facts(ANALYSIS, 99) is None


def test_explanation_is_stored_and_reused(session, game):
    provider = FakeProvider(["Nd4 lässt den Läufer stehen, Nf6 entwickelt und greift an."])

    first = explain_move(session, game, 6, provider)
    session.commit()
    second = explain_move(session, game, 6, provider)

    assert first.text == second.text and not first.cached and second.cached
    assert len(provider.prompts) == 1
    assert session.get(Explanation, (GAME_ID, 6, "ollama", "fake")) is not None


def test_answer_with_invented_moves_is_retried_then_rejected(session, game):
    retry = FakeProvider(["Besser war Qh5.", "Besser war Nf6."])
    assert explain_move(session, game, 6, retry).text == "Besser war Nf6."
    assert "Qh5" in retry.prompts[1]

    stubborn = FakeProvider(["Besser war Qh5.", "Besser war Qh5!"])
    with pytest.raises(CheckFailed):
        explain_move(session, game, 8, stubborn)


def test_move_without_analysis_cannot_be_explained(session, game):
    game.analysis.status = "running"
    with pytest.raises(NotExplainable):
        explain_move(session, game, 6, FakeProvider(["x"]))


def test_provider_comes_from_the_environment(monkeypatch):
    monkeypatch.setenv("CHESS_COACH_EXPLAIN_PROVIDER", "")
    with pytest.raises(ProviderUnavailable):
        configured_provider()
    monkeypatch.setenv("CHESS_COACH_EXPLAIN_PROVIDER", "ollama")
    monkeypatch.setenv("CHESS_COACH_OLLAMA_MODEL", "qwen3")
    assert configured_provider().model == "qwen3"
    monkeypatch.setenv("CHESS_COACH_EXPLAIN_PROVIDER", "claude")
    assert configured_provider().model == "claude-opus-5-5"


def test_ollama_provider_reads_the_chat_answer():
    seen = {}

    def handler(request: httpx2.Request) -> httpx2.Response:
        seen["url"] = str(request.url)
        seen["body"] = json.loads(request.content)
        return httpx2.Response(200, json={"message": {"role": "assistant", "content": " Text "}})

    provider = OllamaProvider(
        model="qwen3", http=httpx2.Client(transport=httpx2.MockTransport(handler))
    )

    assert provider.complete("system", "prompt") == "Text"
    assert seen["url"] == "http://localhost:11434/api/chat"
    assert seen["body"]["stream"] is False
    assert seen["body"]["messages"][0] == {"role": "system", "content": "system"}


def claude_client(handler) -> anthropic.Anthropic:
    return anthropic.Anthropic(
        api_key="test-key",
        max_retries=0,
        http_client=anthropic.DefaultHttpxClient(transport=httpx2.MockTransport(handler)),
    )


def claude_message(text: str, stop_reason: str = "end_turn") -> dict:
    return {
        "id": "msg_test",
        "type": "message",
        "role": "assistant",
        "model": "claude-opus-5-5",
        "content": [{"type": "text", "text": text}],
        "stop_reason": stop_reason,
        "stop_sequence": None,
        "usage": {"input_tokens": 10, "output_tokens": 5},
    }


def test_claude_provider_sends_effort_and_fallbacks():
    seen = {}

    def handler(request: httpx2.Request) -> httpx2.Response:
        seen["body"] = json.loads(request.content)
        seen["beta"] = request.headers.get("anthropic-beta")
        return httpx2.Response(200, json=claude_message("Erklärung."))

    provider = ClaudeProvider(client=claude_client(handler))

    assert provider.complete("system", "prompt") == "Erklärung."
    assert seen["body"]["model"] == "claude-opus-5-5"
    assert seen["body"]["output_config"] == {"effort": "low"}
    assert seen["body"]["fallbacks"] == "default"
    assert "server-side-fallback-2026-07-01" in seen["beta"]


def test_claude_refusal_and_errors_become_unavailable():
    refusal = ClaudeProvider(
        client=claude_client(lambda r: httpx2.Response(200, json=claude_message("", "refusal")))
    )
    with pytest.raises(ProviderUnavailable, match="declined"):
        refusal.complete("s", "p")

    unauthorized = ClaudeProvider(
        client=claude_client(
            lambda r: httpx2.Response(
                401,
                json={"type": "error", "error": {"type": "authentication_error", "message": "x"}},
            )
        )
    )
    with pytest.raises(ProviderUnavailable, match="credentials"):
        unauthorized.complete("s", "p")
