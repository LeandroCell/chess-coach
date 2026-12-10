from datetime import UTC, datetime

import pytest

from analysis.auto import analyze_after_import, auto_analyze_limit, games_to_analyze
from analysis.engine import Engine, EngineUnavailable
from db.models import Base, Game, GameAnalysis, ImportRun, Player
from db.session import make_engine, make_session_factory
from importer.store import store_games
from tests.test_analysis_api import FAKE_ENGINE, GAME, make_client
from tests.test_api import import_games
from tests.test_store import raw_game


def fake_engine() -> Engine:
    return Engine(FAKE_ENGINE)


def no_engine() -> Engine:
    raise EngineUnavailable("STOCKFISH_PATH is not set")


def end_time(day: int) -> int:
    return int(datetime(2026, 11, day, 12, tzinfo=UTC).timestamp())


@pytest.fixture
def session_factory(tmp_path, monkeypatch):
    monkeypatch.setenv("CHESS_COACH_ANALYSIS_DEPTH", "3")
    engine = make_engine(f"sqlite:///{(tmp_path / 'auto.db').as_posix()}")
    Base.metadata.create_all(engine)
    factory = make_session_factory(engine)
    with factory() as session:
        run = ImportRun(player=Player(username="player_a_example"), status="done")
        session.add(run)
        session.flush()
        # Three games of the player on different days, one game of somebody else.
        games = [raw_game(n, end_time=end_time(n)) for n in (1, 2, 3)]
        other = raw_game(9, end_time=end_time(9))
        other["white"] = other["white"] | {"username": "someone_else"}
        other["black"] = other["black"] | {"username": "another_one"}
        store_games(session, [*games, other], import_run_id=run.id)
        session.commit()
    yield factory
    engine.dispose()


def statuses(session_factory) -> dict[str, str]:
    with session_factory() as session:
        return {a.game_id: a.status for a in session.query(GameAnalysis)}


def test_limit_comes_from_the_environment(monkeypatch):
    monkeypatch.setenv("CHESS_COACH_AUTO_ANALYZE", "5")
    assert auto_analyze_limit() == 5
    monkeypatch.delenv("CHESS_COACH_AUTO_ANALYZE")
    assert auto_analyze_limit() == 20


def test_newest_games_of_the_player_are_analysed(session_factory):
    started = analyze_after_import(session_factory, fake_engine, run_id=1, limit=2)

    assert started == 2
    assert statuses(session_factory) == {"chesscom-live-3": "done", "chesscom-live-2": "done"}


def test_games_with_an_analysis_are_skipped(session_factory):
    with session_factory() as session:
        session.add(GameAnalysis(game_id="chesscom-live-3", status="failed"))
        session.commit()
        assert games_to_analyze(session, "PLAYER_A_EXAMPLE", 10) == [
            "chesscom-live-2",
            "chesscom-live-1",
        ]


def test_nothing_is_queued_without_an_engine(session_factory):
    assert analyze_after_import(session_factory, no_engine, run_id=1, limit=5) == 0
    assert statuses(session_factory) == {}


def test_zero_turns_it_off(session_factory):
    assert analyze_after_import(session_factory, fake_engine, run_id=1, limit=0) == 0
    assert statuses(session_factory) == {}


def test_import_endpoint_analyses_new_games(tmp_path, monkeypatch):
    monkeypatch.setenv("CHESS_COACH_AUTO_ANALYZE", "20")
    monkeypatch.setenv("CHESS_COACH_ANALYSIS_DEPTH", "3")
    with make_client(tmp_path, fake_engine) as client:
        import_games(client)

        # TestClient runs both background tasks (import, then analysis) before returning.
        assert client.get(f"{GAME}/analysis/status").json()["status"] == "done"


def test_import_still_works_without_an_engine(tmp_path, monkeypatch):
    monkeypatch.setenv("CHESS_COACH_AUTO_ANALYZE", "20")
    with make_client(tmp_path, no_engine) as client:
        job = import_games(client)

        assert client.get(f"/api/imports/{job['id']}").json()["status"] == "done"
        assert client.get(f"{GAME}/analysis/status").json()["status"] == "none"


def test_games_of_other_players_are_left_alone(session_factory):
    analyze_after_import(session_factory, fake_engine, run_id=1, limit=10)

    with session_factory() as session:
        assert session.get(Game, "chesscom-live-9").analysis is None
