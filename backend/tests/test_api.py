import json
from datetime import UTC, datetime
from pathlib import Path

import httpx2
import pytest
from fastapi.testclient import TestClient

from api.main import create_app
from db.models import OpeningTheory
from importer.cache import ArchiveCache
from importer.chesscom import ChessComClient

FIXTURES = Path(__file__).resolve().parents[2] / "contracts" / "fixtures"
BASE = "https://api.chess.com/pub/player/player_a_example/games"


def load_fixture(name: str) -> dict:
    return json.loads((FIXTURES / name).read_text(encoding="utf-8"))


def seed_theory(client, fixture: dict) -> None:
    """Store the fixture's Stockfish continuation (book: false moves) as computed theory;
    tests have no Stockfish, the fixture shows a real one (Stockfish 19, depth 18)."""
    with client.app.state.session_factory() as session:
        for opening in openings_in(fixture):
            line = " ".join(move["uci"] for move in opening["line"] if move["book"])
            if session.get(OpeningTheory, line) is None:
                theory = [move["uci"] for move in opening["line"] if not move["book"]]
                session.add(
                    OpeningTheory(
                        line=line, moves=" ".join(theory), engine="Stockfish 19", settings="-"
                    )
                )
        session.commit()


def openings_in(data) -> list[dict]:
    if isinstance(data, dict):
        if "family" in data and "line" in data:
            return [data]
        return [found for value in data.values() for found in openings_in(value)]
    if isinstance(data, list):
        return [found for value in data for found in openings_in(value)]
    return []


def fixture_raw_game() -> dict:
    """The contract's fixture game, as Chess.com's monthly archive would deliver it."""
    return {
        "url": "https://www.chess.com/game/live/0000000000",
        "pgn": (FIXTURES / "game-0001.pgn").read_text(encoding="utf-8"),
        "time_control": "300",
        "end_time": int(datetime(2026, 11, 28, 19, 43, 5, tzinfo=UTC).timestamp()),
        "rules": "chess",
        "time_class": "blitz",
        "white": {"username": "player_a_example", "rating": 1210, "result": "checkmated"},
        "black": {"username": "opponent_example", "rating": 1185, "result": "win"},
    }


# Where our data differs from the hand-written fixture on purpose.
OUR_VALUES = {
    "id": "chesscom-live-0000000000",
    "analysisStatus": "none",  # no analysis requested in these tests
}


@pytest.fixture
def chesscom():
    routes = {
        f"{BASE}/archives": httpx2.Response(200, json={"archives": [f"{BASE}/2026/11"]}),
        f"{BASE}/2026/11": httpx2.Response(200, json={"games": [fixture_raw_game()]}),
    }
    return routes


MINI_BOOK = Path(__file__).with_name("openings")


@pytest.fixture
def client(tmp_path, chesscom, monkeypatch):
    # A small opening book that names the fixture game like the full Lichess list does.
    monkeypatch.setenv("CHESS_COACH_OPENINGS_DIR", str(MINI_BOOK))

    def handler(request: httpx2.Request) -> httpx2.Response:
        return chesscom.get(str(request.url), httpx2.Response(404))

    def client_factory() -> ChessComClient:
        return ChessComClient(
            cache=ArchiveCache(tmp_path / "cache"),
            http=httpx2.Client(transport=httpx2.MockTransport(handler)),
        )

    app = create_app(f"sqlite:///{(tmp_path / 'api.db').as_posix()}", client_factory)
    with TestClient(app) as test_client:  # "with" runs startup: migrations, DB session
        yield test_client


def import_games(client) -> dict:
    response = client.post("/api/imports", json={"username": "player_a_example"})
    assert response.status_code == 202
    return response.json()


def test_import_runs_in_background_and_reports_progress(client):
    job = import_games(client)
    assert job["status"] == "queued"
    assert job["archivesTotal"] == 1

    # TestClient runs background tasks before returning, so the job is finished now.
    finished = client.get(f"/api/imports/{job['id']}").json()
    assert finished["status"] == "done"
    assert finished["archivesDone"] == 1
    assert finished["gamesImported"] == 1
    assert finished["finishedAt"] is not None
    assert set(finished) == set(load_fixture("import-job-running.json"))


def test_import_of_unknown_user_is_404(client):
    response = client.post("/api/imports", json={"username": "nobody"})

    assert response.status_code == 404
    assert "nobody" in response.json()["detail"]


def test_import_since_must_be_a_month(client):
    response = client.post("/api/imports", json={"username": "x", "since": "2026-1"})

    assert response.status_code == 422


def test_failed_month_marks_import_failed(client, chesscom):
    chesscom[f"{BASE}/2026/11"] = httpx2.Response(500)

    job = import_games(client)

    finished = client.get(f"/api/imports/{job['id']}").json()
    assert finished["status"] == "failed"
    assert "500" in finished["error"]


def test_unknown_import_is_404(client):
    assert client.get("/api/imports/999").status_code == 404
    assert client.get("/api/imports/abc").status_code == 404


def test_game_list_matches_contract_fixture(client):
    import_games(client)
    expected = load_fixture("games-list.json")
    seed_theory(client, expected)

    body = client.get("/api/games").json()

    expected["items"] = [item | OUR_VALUES for item in expected["items"]]
    assert body == expected


def test_game_detail_matches_contract_fixture(client):
    import_games(client)
    expected = load_fixture("game-0001-detail.json")
    seed_theory(client, expected)

    body = client.get("/api/games/chesscom-live-0000000000").json()

    assert body == expected | OUR_VALUES


def test_game_list_filters_by_username_case_insensitively(client):
    import_games(client)

    assert client.get("/api/games", params={"username": "OPPONENT_example"}).json()["total"] == 1
    assert client.get("/api/games", params={"username": "someone_else"}).json()["total"] == 0


def test_game_list_paging(client):
    import_games(client)

    body = client.get("/api/games", params={"limit": 1, "offset": 1}).json()

    assert body["items"] == []
    assert (body["total"], body["limit"], body["offset"]) == (1, 1, 1)
    assert client.get("/api/games", params={"limit": 500}).status_code == 422


def test_unknown_game_is_404(client):
    response = client.get("/api/games/chesscom-live-1")

    assert response.status_code == 404
    assert response.json() == {"detail": "Game not found"}
