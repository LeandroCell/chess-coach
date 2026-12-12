import json
import sys
from pathlib import Path

import chess
import httpx2
import pytest
from fastapi.testclient import TestClient

from analysis.engine import Engine, EngineUnavailable
from api.main import create_app
from importer.cache import ArchiveCache
from importer.chesscom import ChessComClient
from tests.test_api import BASE, fixture_raw_game, import_games, load_fixture

FAKE_ENGINE = [sys.executable, str(Path(__file__).with_name("fake_uci.py"))]
GAME = "/api/games/chesscom-live-0000000000"
START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"


def make_client(tmp_path, engine_factory, **factories):
    routes = {
        f"{BASE}/archives": httpx2.Response(200, json={"archives": [f"{BASE}/2026/11"]}),
        f"{BASE}/2026/11": httpx2.Response(200, json={"games": [fixture_raw_game()]}),
    }

    def client_factory() -> ChessComClient:
        return ChessComClient(
            cache=ArchiveCache(tmp_path / "cache"),
            http=httpx2.Client(
                transport=httpx2.MockTransport(
                    lambda request: routes.get(str(request.url), httpx2.Response(404))
                )
            ),
        )

    app = create_app(
        f"sqlite:///{(tmp_path / 'api.db').as_posix()}",
        client_factory,
        engine_factory,
        **factories,
    )
    return TestClient(app)


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("CHESS_COACH_ANALYSIS_DEPTH", "3")
    with make_client(tmp_path, lambda: Engine(FAKE_ENGINE)) as test_client:
        import_games(test_client)
        yield test_client


@pytest.fixture
def client_without_engine(tmp_path):
    def no_engine() -> Engine:
        raise EngineUnavailable("STOCKFISH_PATH is not set")

    with make_client(tmp_path, no_engine) as test_client:
        import_games(test_client)
        yield test_client


def test_status_is_none_before_any_request(client):
    status = client.get(f"{GAME}/analysis/status").json()

    assert status == {
        "gameId": "chesscom-live-0000000000",
        "status": "none",
        "pliesTotal": None,
        "pliesDone": None,
        "error": None,
    }
    assert client.get(f"{GAME}/analysis").status_code == 409


def test_requested_analysis_runs_and_matches_the_fixture_shape(client):
    response = client.post(f"{GAME}/analysis")
    assert response.status_code == 202
    assert response.json()["status"] == "queued"
    assert set(response.json()) == set(load_fixture("analysis-status-running.json"))

    # TestClient runs background tasks before returning, so the analysis is finished.
    status = client.get(f"{GAME}/analysis/status").json()
    assert status["status"] == "done"
    assert status["pliesDone"] == status["pliesTotal"] == 14

    analysis = client.get(f"{GAME}/analysis").json()
    fixture = load_fixture("game-0001-analysis.json")
    assert set(analysis) == set(fixture)
    assert len(analysis["moves"]) == len(fixture["moves"]) == 14
    assert set(analysis["moves"][0]) == set(fixture["moves"][0])
    assert analysis["engine"]["depth"] == 3
    assert [move["san"] for move in analysis["moves"]] == [m["san"] for m in fixture["moves"]]

    assert client.get(GAME).json()["analysisStatus"] == "done"
    assert client.get("/api/games").json()["items"][0]["analysisStatus"] == "done"


def test_second_request_returns_the_current_status(client):
    client.post(f"{GAME}/analysis")

    again = client.post(f"{GAME}/analysis")

    assert again.status_code == 202
    assert again.json()["status"] == "done"


def test_failed_analysis_reports_the_error(client_without_engine):
    client_without_engine.post(f"{GAME}/analysis")

    status = client_without_engine.get(f"{GAME}/analysis/status").json()
    assert status["status"] == "failed"
    assert status["error"] == "STOCKFISH_PATH is not set"
    assert client_without_engine.get(f"{GAME}/analysis").status_code == 409


@pytest.mark.parametrize(
    ("method", "path"),
    [("post", "/analysis"), ("get", "/analysis"), ("get", "/analysis/status")],
)
def test_unknown_game_is_404(client, method, path):
    response = client.request(method, f"/api/games/nope{path}")

    assert response.status_code == 404
    assert response.json() == {"detail": "Game not found"}


def test_evaluate_matches_the_fixture_shape(client):
    response = client.post("/api/evaluate", json={"fen": START_FEN})

    assert response.status_code == 200
    body = response.json()
    assert set(body) == set(load_fixture("evaluate-startpos.json"))
    assert body["fen"] == START_FEN
    assert body["eval"] == {"cp": 0}
    assert body["winPercent"] == 50.0
    assert body["depth"] == 12
    assert body["bestMove"]["uci"] == "a2a3"  # fake engine: first move in UCI order
    assert body["bestMove"]["san"] == "a3"
    # Fake engine line: best move, then the first reply in UCI order.
    assert body["pv"] == [{"uci": "a2a3", "san": "a3"}, {"uci": "a7a5", "san": "a5"}]


def test_evaluate_returns_as_many_lines_as_asked(client):
    one = client.post("/api/evaluate", json={"fen": START_FEN}).json()
    assert one["lines"] == [
        {"rank": 1, "eval": {"cp": 0}, "pv": ["a2a3", "a7a5"], "pvSan": ["a3", "a5"]}
    ]

    three = client.post("/api/evaluate", json={"fen": START_FEN, "multipv": 3}).json()
    assert [line["rank"] for line in three["lines"]] == [1, 2, 3]
    assert [line["pv"][0] for line in three["lines"]] == ["a2a3", "a2a4", "b1a3"]
    assert three["bestMove"]["uci"] == "a2a3"

    for multipv in (0, 6):
        response = client.post("/api/evaluate", json={"fen": START_FEN, "multipv": multipv})
        assert response.status_code == 422


def test_evaluate_of_a_finished_game_has_no_best_move(client):
    mated = "R5k1/5ppp/8/8/8/8/8/6K1 b - - 1 1"

    body = client.post("/api/evaluate", json={"fen": mated}).json()

    assert body["eval"] == {"mate": 0}
    assert body["bestMove"] is None
    assert body["pv"] == []
    assert body["lines"] == []


@pytest.mark.parametrize("fen", ["not a fen", "8/8/8/8/8/8/8/8 w - - 0 1"])
def test_evaluate_rejects_invalid_positions(client, fen):
    response = client.post("/api/evaluate", json={"fen": fen})

    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["body", "fen"]


def test_evaluate_without_engine_is_503(client_without_engine):
    response = client_without_engine.post("/api/evaluate", json={"fen": START_FEN})

    assert response.status_code == 503
    assert "STOCKFISH_PATH" in response.json()["detail"]


def test_analysis_has_the_v2_tags(client):
    client.post(f"{GAME}/analysis")
    analysis = client.get(f"{GAME}/analysis").json()

    # 14 plies of an open game: still the opening; 5+0 blitz -> 30 s time-trouble threshold.
    assert analysis["phases"] == {"middlegameStart": None, "endgameStart": None}
    assert {move["phase"] for move in analysis["moves"]} == {"opening"}
    assert analysis["timeTrouble"]["thresholdSeconds"] == 30
    assert not any(move["inTimeTrouble"] for move in analysis["moves"])
    for move in analysis["moves"]:
        if move["classification"] == "none":
            assert move["missedMotifs"] == []
    for moment in analysis["criticalMoments"]:
        assert "missedMotifs" in moment


def test_analysis_stored_before_v2_gets_the_tags(client, tmp_path):
    from sqlalchemy import create_engine
    from sqlalchemy.orm import Session

    from db.models import GameAnalysis

    client.post(f"{GAME}/analysis")
    engine = create_engine(f"sqlite:///{(tmp_path / 'api.db').as_posix()}")
    with Session(engine) as session:
        row = session.get(GameAnalysis, "chesscom-live-0000000000")
        old = dict(row.result)
        for key in ("phases", "timeTrouble", "qualityCounts", "tagsVersion"):
            old.pop(key)
        derived = ("phase", "inTimeTrouble", "missedMotifs", "quality")
        old["moves"] = [
            {k: v for k, v in move.items() if k not in derived} for move in old["moves"]
        ]
        old["criticalMoments"] = [
            {k: v for k, v in moment.items() if k != "missedMotifs"}
            for moment in old["criticalMoments"]
        ]
        row.result = old
        session.commit()

    analysis = client.get(f"{GAME}/analysis")
    assert analysis.status_code == 200
    assert analysis.json()["phases"] == {"middlegameStart": None, "endgameStart": None}
    assert all("quality" in move for move in analysis.json()["moves"])
    with Session(engine) as session:
        assert "phases" in session.get(GameAnalysis, "chesscom-live-0000000000").result
    engine.dispose()


def test_bot_endpoint_matches_the_fixture_shape(client):
    response = client.post("/api/bot/move", json={"fen": START_FEN, "elo": 1800})

    assert response.status_code == 200
    body = response.json()
    assert set(body) == set(load_fixture("bot-move.json"))
    assert body == {"move": {"uci": "a2a3", "san": "a3"}, "engine": "stockfish"}


@pytest.mark.parametrize(
    "payload",
    [
        {"fen": START_FEN, "elo": 99},
        {"fen": START_FEN, "elo": 3201},
        {"fen": "not a fen", "elo": 800},
        {"fen": "R5k1/5ppp/8/8/8/8/8/6K1 b - - 1 1", "elo": 800},  # checkmated
    ],
)
def test_bot_endpoint_rejects_bad_input(client, payload):
    assert client.post("/api/bot/move", json=payload).status_code == 422


def test_bot_endpoint_without_engine_is_503(client_without_engine):
    response = client_without_engine.post("/api/bot/move", json={"fen": START_FEN, "elo": 800})

    assert response.status_code == 503


def test_explanation_needs_a_finished_analysis_and_a_model(client):
    assert client.post(f"{GAME}/moves/6/explanation").status_code == 409
    client.post(f"{GAME}/analysis")

    response = client.post(f"{GAME}/moves/6/explanation")

    assert response.status_code == 503  # tests configure no language model
    assert client.post("/api/games/nope/moves/1/explanation").status_code == 404


def test_explanation_matches_the_fixture_shape(client):
    from tests.test_explain import FakeProvider

    client.post(f"{GAME}/analysis")
    provider = FakeProvider(["Der Zug war in Ordnung."])
    client.app.state.explain_provider_factory = lambda: provider

    first = client.post(f"{GAME}/moves/6/explanation").json()
    second = client.post(f"{GAME}/moves/6/explanation").json()

    assert set(first) == set(load_fixture("move-explanation.json"))
    assert first["text"] == "Der Zug war in Ordnung." and first["provider"] == "ollama"
    assert (first["cached"], second["cached"]) == (False, True)
    assert client.post(f"{GAME}/moves/99/explanation").status_code == 404


def read_events(text: str) -> list[tuple[str, dict]]:
    events = []
    for block in text.strip().split("\n\n"):
        lines = dict(line.split(": ", 1) for line in block.splitlines())
        events.append((lines["event"], json.loads(lines["data"])))
    return events


def test_explanation_stream_sends_checked_sentences_then_the_result(client):
    from tests.test_explain import StreamingProvider

    assert client.post(f"{GAME}/moves/6/explanation/stream").status_code == 409
    client.post(f"{GAME}/analysis")
    assert client.post(f"{GAME}/moves/6/explanation/stream").status_code == 503
    provider = StreamingProvider([], pieces=["Der Zug war ungenau. ", "Besser war Entwicklung."])
    client.app.state.explain_provider_factory = lambda: provider
    assert client.post(f"{GAME}/moves/99/explanation/stream").status_code == 404

    response = client.post(f"{GAME}/moves/6/explanation/stream")
    assert response.headers["content-type"].startswith("text/event-stream")
    events = read_events(response.text)
    assert events[:2] == [
        ("sentence", {"text": "Der Zug war ungenau."}),
        ("sentence", {"text": "Besser war Entwicklung."}),
    ]
    kind, done = events[2]
    assert kind == "done"
    assert set(done) == set(load_fixture("move-explanation.json"))
    assert done["text"] == "Der Zug war ungenau. Besser war Entwicklung."
    assert done["cached"] is False

    # Stored: the normal endpoint returns it from the cache.
    assert client.post(f"{GAME}/moves/6/explanation").json()["cached"] is True


def test_warmup_loads_a_local_model_in_the_background(client):
    from tests.test_explain import FakeProvider

    assert client.post("/api/explain/warmup").json() == {
        "provider": None,
        "model": None,
        "warming": False,
    }  # tests configure no language model

    claude = FakeProvider([], name="claude", model="claude-x")
    client.app.state.explain_provider_factory = lambda: claude
    assert client.post("/api/explain/warmup").json()["warming"] is False

    warmed = []
    local = FakeProvider([])
    local.warm_up = lambda: warmed.append(True)
    client.app.state.explain_provider_factory = lambda: local
    body = client.post("/api/explain/warmup").json()
    assert body == {"provider": "ollama", "model": "fake", "warming": True}
    assert warmed == [True]  # background task ran after the response


def test_bot_uses_maia_in_its_range(tmp_path):
    from analysis.maia import Maia, available_levels
    from tests.test_maia import FAKE_LC0

    nets = tmp_path / "nets"
    nets.mkdir()
    (nets / "maia-1100.pb.gz").write_bytes(b"net")
    maia = {"broken": False}

    def maia_factory() -> Maia:
        if maia["broken"]:
            raise RuntimeError("Lc0 crashed")
        return Maia(FAKE_LC0, available_levels(nets))

    with make_client(tmp_path, lambda: Engine(FAKE_ENGINE), maia_factory=maia_factory) as client:
        weak = client.post("/api/bot/move", json={"fen": START_FEN, "elo": 400}).json()
        assert weak["engine"] == "maia"
        strong = client.post("/api/bot/move", json={"fen": START_FEN, "elo": 1800}).json()
        assert strong["engine"] == "stockfish"  # above the only net (Lichess 1100)

        maia["broken"] = True
        client.app.state.maia.close()
        fallback = client.post("/api/bot/move", json={"fen": START_FEN, "elo": 400}).json()
        assert fallback["engine"] == "stockfish"


def test_bot_without_lc0_uses_stockfish(client):
    response = client.post("/api/bot/move", json={"fen": START_FEN, "elo": 400})
    assert response.json()["engine"] == "stockfish"  # LC0_PATH is empty in tests


def maia_client(tmp_path, nets_dir=None):
    from analysis.maia import Maia, available_levels
    from tests.test_maia import FAKE_LC0

    nets = nets_dir or tmp_path / "nets"
    nets.mkdir(exist_ok=True)
    (nets / "maia-1100.pb.gz").write_bytes(b"net")
    return make_client(
        tmp_path,
        lambda: Engine(FAKE_ENGINE),
        maia_factory=lambda: Maia(FAKE_LC0, available_levels(nets)),
    )


def test_bot_engine_choice(tmp_path):
    with maia_client(tmp_path) as client:

        def engine(elo, choice):
            body = {"fen": START_FEN, "elo": elo, "engine": choice}
            return client.post("/api/bot/move", json=body).json()["engine"]

        assert engine(400, "auto") == "maia"
        assert engine(400, "stockfish") == "stockfish"
        assert engine(2500, "maia") == "maia"  # above the range: strongest net
        assert engine(2500, "auto") == "stockfish"
        body = {"fen": START_FEN, "elo": 400, "engine": "lc0"}
        assert client.post("/api/bot/move", json=body).status_code == 422


def test_bot_engine_maia_without_lc0_is_503(client):
    body = {"fen": START_FEN, "elo": 400, "engine": "maia"}
    response = client.post("/api/bot/move", json=body)
    assert response.status_code == 503
    assert "LC0_PATH" in response.json()["detail"]


def test_bot_engines_lists_what_can_play(tmp_path, client):
    stockfish_only = client.get("/api/bot/engines").json()["engines"]
    assert set(stockfish_only[0]) == set(load_fixture("bot-engines.json")["engines"][0])
    assert stockfish_only[0] == {
        "engine": "stockfish",
        "available": True,
        "minElo": 100,
        "maxElo": 3200,
        "detail": None,
    }
    assert stockfish_only[1]["engine"] == "maia"
    assert not stockfish_only[1]["available"]
    assert "LC0_PATH" in stockfish_only[1]["detail"]
    assert stockfish_only[2]["engine"] == "own"
    assert not stockfish_only[2]["available"]
    assert "OWN_ENGINE_PATH" in stockfish_only[2]["detail"]

    app_dir = tmp_path / "maia-app"
    app_dir.mkdir()
    with maia_client(app_dir) as maia:
        _, info, _ = maia.get("/api/bot/engines").json()["engines"]
    assert info["available"] and info["detail"] is None
    assert info["maxElo"] == 514  # maia-1100 ~ Chess.com 514


def test_bot_own_engine_only_on_request(tmp_path, client, monkeypatch):
    body = {"fen": START_FEN, "elo": 1500, "engine": "own"}
    response = client.post("/api/bot/move", json=body)
    assert response.status_code == 503
    assert "OWN_ENGINE_PATH" in response.json()["detail"]

    monkeypatch.setenv("CHESS_COACH_BOT_MOVETIME", "0.05")
    app_dir = tmp_path / "own-app"
    app_dir.mkdir()
    # The fake UCI engine stands in for our Rust engine.
    with make_client(
        app_dir, lambda: Engine(FAKE_ENGINE), own_engine_factory=lambda: Engine(FAKE_ENGINE)
    ) as own:
        reply = own.post("/api/bot/move", json=body).json()
        assert reply["engine"] == "own"
        assert chess.Move.from_uci(reply["move"]["uci"]) in chess.Board().legal_moves
        auto = own.post("/api/bot/move", json={**body, "engine": "auto"}).json()
        assert auto["engine"] == "stockfish"  # auto never picks our engine
        info = own.get("/api/bot/engines").json()["engines"][2]
    assert info == {
        "engine": "own",
        "available": True,
        "minElo": 100,
        "maxElo": 3200,
        "detail": None,
    }
