import sys
from pathlib import Path

import pytest

from analysis.engine import Engine, EngineSettings, EngineUnavailable
from analysis.jobs import request_analysis, run_analysis
from db.models import Base, Game, GameAnalysis, PositionEvaluation
from db.session import make_engine, make_session_factory
from importer.store import store_games
from tests.test_store import raw_game

FAKE_ENGINE = [sys.executable, str(Path(__file__).with_name("fake_uci.py"))]
SETTINGS = EngineSettings(depth=4, multipv=2)
GAME_ID = "chesscom-live-1"


@pytest.fixture
def session_factory(tmp_path):
    engine = make_engine(f"sqlite:///{(tmp_path / 'jobs.db').as_posix()}")
    Base.metadata.create_all(engine)
    factory = make_session_factory(engine)
    with factory() as session:
        store_games(session, [raw_game()])
        session.commit()
    yield factory
    engine.dispose()


def fake_engine() -> Engine:
    return Engine(FAKE_ENGINE)


def queue_and_run(session_factory, engine_factory=fake_engine) -> GameAnalysis:
    with session_factory() as session:
        _, start = request_analysis(session, session.get(Game, GAME_ID))
        assert start
    run_analysis(session_factory, engine_factory, GAME_ID, SETTINGS)
    session = session_factory()
    return session.get(GameAnalysis, GAME_ID)


def test_analysis_runs_to_done_with_one_entry_per_move(session_factory):
    analysis = queue_and_run(session_factory)

    assert analysis.status == "done"
    assert analysis.plies_total == analysis.plies_done == 14
    report = analysis.result
    assert report["engine"] == {"name": "FakeFish 1", "depth": 4, "nodes": None, "multiPv": 2}
    assert len(report["moves"]) == 14
    assert [move["ply"] for move in report["moves"]] == list(range(1, 15))
    assert report["initialEval"] == {"cp": 0}
    assert report["initialWinPercent"] == 50.0


def test_report_follows_the_contract_conventions(session_factory):
    report = queue_and_run(session_factory).result
    first, last = report["moves"][0], report["moves"][-1]

    # Lines belong to the position before the move, with SAN for display.
    assert first["lines"][0]["rank"] == 1
    assert len(first["lines"][0]["pvSan"]) == len(first["lines"][0]["pv"]) > 0
    assert first["bestMove"]["uci"] == first["lines"][0]["pv"][0]
    # The game ends with Black mating: White to move and mated.
    assert last["san"] == "Nf3#"
    assert last["eval"] == {"mate": 0}
    assert last["winPercent"] == 2.5  # mate counts as -1000 cp, like on Lichess
    assert last["classification"] == "none"
    assert all(move["winPercentLoss"] >= 0 for move in report["moves"])
    assert set(report["accuracy"]) == {"white", "black"}
    assert 1 <= len(report["criticalMoments"]) <= 5
    plies = [moment["ply"] for moment in report["criticalMoments"]]
    assert plies == sorted(plies)


def test_evaluations_are_cached_and_reused(session_factory):
    queue_and_run(session_factory)
    with session_factory() as session:
        cached = session.query(PositionEvaluation).count()
        session.get(GameAnalysis, GAME_ID).status = "failed"  # allow a second run
        session.commit()

    queue_and_run(session_factory)

    with session_factory() as session:
        assert session.query(PositionEvaluation).count() == cached == 15


def test_request_is_idempotent_while_queued_or_done(session_factory):
    queue_and_run(session_factory)
    with session_factory() as session:
        analysis, start = request_analysis(session, session.get(Game, GAME_ID))
        assert not start
        assert analysis.status == "done"


def test_missing_engine_marks_the_analysis_failed(session_factory):
    def no_engine() -> Engine:
        raise EngineUnavailable("STOCKFISH_PATH is not set")

    analysis = queue_and_run(session_factory, no_engine)

    assert analysis.status == "failed"
    assert analysis.error == "STOCKFISH_PATH is not set"
    assert analysis.finished_at is not None

    with session_factory() as session:
        again, start = request_analysis(session, session.get(Game, GAME_ID))
        assert start and again.status == "queued" and again.error is None
