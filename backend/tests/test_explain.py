import json
from dataclasses import dataclass, field

import anthropic
import httpx2
import pytest

from db.models import Explanation, Game, GameAnalysis
from explain.check import unknown_moves, wrong_pieces
from explain.facts import facts_text, move_facts
from explain.providers import (
    ClaudeProvider,
    OllamaProvider,
    ProviderUnavailable,
    configured_provider,
)
from explain.service import (
    SYSTEM,
    CheckFailed,
    NotExplainable,
    explain_move,
    explain_move_stream,
    split_sentences,
)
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


def test_long_answers_are_cut_to_two_sentences(session, game):
    provider = FakeProvider(["Nd4 lässt viel zu. Besser war Nf6. Das entwickelt. Und mehr."])
    assert explain_move(session, game, 6, provider).text == "Nd4 lässt viel zu. Besser war Nf6."


def test_the_prompt_asks_for_short_concrete_answers():
    assert "Höchstens zwei kurze Sätze" in SYSTEM
    assert "keine Prozentzahlen" in SYSTEM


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
    assert configured_provider().model == "claude-haiku-5-5"
    monkeypatch.setenv("CHESS_COACH_CLAUDE_MODEL", "claude-opus-5-5")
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
        "model": "claude-haiku-5-5",
        "content": [{"type": "text", "text": text}],
        "stop_reason": stop_reason,
        "stop_sequence": None,
        "usage": {"input_tokens": 10, "output_tokens": 5},
    }


def test_claude_provider_uses_haiku_without_fallbacks():
    seen = {}

    def handler(request: httpx2.Request) -> httpx2.Response:
        seen["body"] = json.loads(request.content)
        seen["beta"] = request.headers.get("anthropic-beta")
        return httpx2.Response(200, json=claude_message("Erklärung."))

    provider = ClaudeProvider(client=claude_client(handler))

    assert provider.complete("system", "prompt") == "Erklärung."
    assert seen["body"]["model"] == "claude-haiku-5-5"
    assert seen["body"]["output_config"] == {"effort": "low"}
    assert "fallbacks" not in seen["body"]
    assert not seen["beta"]


def test_claude_provider_sends_effort_and_fallbacks():
    seen = {}

    def handler(request: httpx2.Request) -> httpx2.Response:
        seen["body"] = json.loads(request.content)
        seen["beta"] = request.headers.get("anthropic-beta")
        return httpx2.Response(200, json=claude_message("Erklärung."))

    provider = ClaudeProvider(model="claude-opus-5-5", client=claude_client(handler))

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


def test_ollama_keeps_the_model_loaded_for_a_while():
    seen = {}

    def handler(request: httpx2.Request) -> httpx2.Response:
        seen["body"] = json.loads(request.content)
        return httpx2.Response(200, json={"message": {"content": "Text"}})

    provider = OllamaProvider(
        model="m", http=httpx2.Client(transport=httpx2.MockTransport(handler))
    )
    provider.complete("system", "prompt")
    assert seen["body"]["keep_alive"] == "30m"
    assert seen["body"]["think"] is False


@pytest.mark.parametrize(
    ("setting", "sent"), [("30m", "30m"), ("-1m", "-1m"), ("-1", -1), ("0", 0), (" 300 ", 300)]
)
def test_keep_alive_numbers_are_sent_as_numbers(setting, sent):
    from explain.providers import keep_alive_value

    assert keep_alive_value(setting) == sent


def test_warm_up_loads_the_model_and_never_raises():
    seen = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        seen.append((request.url.path, json.loads(request.content)))
        if len(seen) == 1:
            raise httpx2.ConnectError("connection refused", request=request)
        return httpx2.Response(200, json={"done": True})

    started = []
    provider = OllamaProvider(
        model="m",
        keep_alive="-1",
        http=httpx2.Client(transport=httpx2.MockTransport(handler)),
        starter=lambda url: started.append(url) or True,
    )
    provider.warm_up()
    assert started == ["http://localhost:11434"]
    assert seen[-1] == ("/api/generate", {"model": "m", "keep_alive": -1})

    def broken(request: httpx2.Request) -> httpx2.Response:
        return httpx2.Response(500)

    OllamaProvider(model="m", http=httpx2.Client(transport=httpx2.MockTransport(broken))).warm_up()


def test_ollama_streams_the_answer_in_pieces():
    lines = [
        {"message": {"content": "Nd4 "}, "done": False},
        {"message": {"content": "war ungenau."}, "done": False},
        {"message": {"content": ""}, "done": True},
    ]

    def handler(request: httpx2.Request) -> httpx2.Response:
        assert json.loads(request.content)["stream"] is True
        body = "\n".join(json.dumps(line) for line in lines) + "\n"
        return httpx2.Response(200, content=body.encode())

    provider = OllamaProvider(
        model="m", http=httpx2.Client(transport=httpx2.MockTransport(handler))
    )
    assert list(provider.stream("system", "prompt")) == ["Nd4 ", "war ungenau."]


def test_providers_without_streaming_answer_in_one_piece():
    from explain.providers import stream_answer

    assert list(stream_answer(FakeProvider(["Ganz."]), "s", "p")) == ["Ganz."]


def test_ollama_is_started_when_not_running():
    calls = {"posts": 0, "started": []}

    def handler(request: httpx2.Request) -> httpx2.Response:
        calls["posts"] += 1
        if not calls["started"]:
            raise httpx2.ConnectError("connection refused", request=request)
        return httpx2.Response(200, json={"message": {"content": "Text"}})

    def starter(url: str) -> bool:
        calls["started"].append(url)
        return True

    provider = OllamaProvider(
        model="m",
        http=httpx2.Client(transport=httpx2.MockTransport(handler)),
        starter=starter,
    )
    assert provider.complete("system", "prompt") == "Text"
    assert calls == {"posts": 2, "started": ["http://localhost:11434"]}


def test_ollama_unavailable_when_it_cannot_be_started():
    def handler(request: httpx2.Request) -> httpx2.Response:
        raise httpx2.ConnectError("connection refused", request=request)

    for starter in (None, lambda url: False):
        provider = OllamaProvider(
            model="m",
            http=httpx2.Client(transport=httpx2.MockTransport(handler)),
            starter=starter,
        )
        with pytest.raises(ProviderUnavailable):
            provider.complete("system", "prompt")


def test_start_ollama_runs_serve_hidden_and_waits(monkeypatch):
    from explain import providers

    started = []
    answers = iter([False, False, True])  # not running, still starting, up
    monkeypatch.setenv("CHESS_COACH_OLLAMA_PATH", "C:/Ollama/ollama.exe")
    monkeypatch.setattr(providers, "ollama_running", lambda url: next(answers))
    monkeypatch.setattr(providers.time, "sleep", lambda seconds: None)
    monkeypatch.setattr(
        providers.subprocess, "Popen", lambda args, **kwargs: started.append((args, kwargs))
    )

    assert providers.start_ollama("http://localhost:11434") is True
    assert [args for args, _ in started] == [["C:/Ollama/ollama.exe", "serve"]]
    assert started[0][1]["stdout"] is providers.subprocess.DEVNULL


def test_start_ollama_only_for_a_local_server(monkeypatch):
    from explain import providers

    monkeypatch.setenv("CHESS_COACH_OLLAMA_PATH", "C:/Ollama/ollama.exe")
    monkeypatch.setattr(
        providers.subprocess, "Popen", lambda *a, **k: pytest.fail("must not start")
    )
    assert providers.start_ollama("http://gpu-box:11434") is False


def test_start_ollama_without_the_program(monkeypatch):
    from explain import providers

    monkeypatch.delenv("CHESS_COACH_OLLAMA_PATH", raising=False)
    monkeypatch.setattr(providers, "find_ollama", lambda: None)
    assert providers.start_ollama("http://localhost:11434") is False


def test_ollama_autostart_and_keep_alive_from_the_environment(monkeypatch):
    from explain import providers

    monkeypatch.setenv("CHESS_COACH_EXPLAIN_PROVIDER", "ollama")
    monkeypatch.setenv("CHESS_COACH_OLLAMA_MODEL", "m")
    assert configured_provider().starter is providers.start_ollama
    monkeypatch.setenv("CHESS_COACH_OLLAMA_AUTOSTART", "0")
    monkeypatch.setenv("CHESS_COACH_OLLAMA_KEEP_ALIVE", "0")
    provider = configured_provider()
    assert provider.starter is None
    assert provider.keep_alive == "0"


@pytest.mark.parametrize(
    ("text", "wrong"),
    [
        ("Der Springerzug Qf6 war schwach.", ["Qf6"]),
        ("Qf6 (Springer) verliert Zeit.", ["Qf6"]),
        ("Besser war Nf3, ein Läuferzug.", ["Nf3"]),
        ("Der Springer nach Nf3 entwickelt.", []),
        ("Nd4 lässt den Läufer stehen, Nf6 entwickelt.", []),
        ("Die kurze Rochade O-O bringt den König in Sicherheit.", []),
        ("Der Bauer exd5 öffnet die Linie.", []),
    ],
)
def test_wrong_piece_names_are_found(text, wrong):
    assert wrong_pieces(text) == wrong


def test_facts_name_the_piece_and_the_material():
    facts = move_facts(ANALYSIS, 6)  # 3...Nd4
    assert facts.played_detail == "Springer von c6 nach d4"
    assert facts.best_detail == "Springer von g8 nach f6"
    text = facts_text(facts)
    assert "Materialbilanz des Ziehenden vor dem Zug: +0 Bauern" in text
    assert f"({facts.played_detail})" in text


def test_answer_with_the_wrong_piece_is_retried(session, game):
    provider = FakeProvider(["Der Damenzug Nd4 war schwach.", "Nd4 war schwach."])
    assert explain_move(session, game, 6, provider).text == "Nd4 war schwach."
    assert "falsche Figur" in provider.prompts[1]


@dataclass
class StreamingProvider(FakeProvider):
    pieces: list[str] = field(default_factory=list)

    def stream(self, system: str, prompt: str):
        self.prompts.append(prompt)
        yield from self.pieces


def test_split_sentences_keeps_move_numbers_together():
    assert split_sentences("Nach 3... Nd4 droht viel. Besser war Nf6! Dann") == (
        ["Nach 3... Nd4 droht viel.", "Besser war Nf6!"],
        "Dann",
    )
    assert split_sentences("1. e4 e5, dann z. B. Nf3. Gut") == (
        ["1. e4 e5, dann z. B. Nf3."],
        "Gut",
    )


def test_streamed_sentences_are_checked_stored_and_cut_after_two(session, game):
    provider = StreamingProvider(
        [], pieces=["Nd4 lässt ", "viel zu. Besser war ", "Nf6. Das ", "entwickelt."]
    )
    events = list(explain_move_stream(session, game, 6, provider))

    assert events[:-1] == [
        ("sentence", "Nd4 lässt viel zu."),
        ("sentence", "Besser war Nf6."),
    ]
    kind, result = events[-1]
    assert kind == "done" and not result.cached
    assert result.text == "Nd4 lässt viel zu. Besser war Nf6."
    session.commit()

    cached = list(explain_move_stream(session, game, 6, provider))
    assert [kind for kind, _ in cached] == ["sentence", "sentence", "done"]
    assert cached[-1][1].cached


def test_a_failing_sentence_is_never_sent(session, game):
    provider = StreamingProvider(
        ["Besser war Nf6."], pieces=["Nd4 war ungenau. ", "Besser war Qh5. ", "Gut."]
    )
    events = list(explain_move_stream(session, game, 6, provider))

    assert events == [
        ("sentence", "Nd4 war ungenau."),
        ("reset", None),
        ("sentence", "Besser war Nf6."),
        ("done", events[-1][1]),
    ]
    assert "Qh5" in provider.prompts[1]
    assert all("Qh5" not in str(payload) for _, payload in events)


def test_stream_ends_with_an_error_when_the_retry_fails_too(session, game):
    provider = StreamingProvider(["Besser war Qh5."], pieces=["Besser war Qh5."])
    events = list(explain_move_stream(session, game, 6, provider))
    assert [kind for kind, _ in events] == ["reset", "error"]
