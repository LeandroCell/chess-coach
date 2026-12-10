import chess
import pytest

from analysis.cache import evaluate_cached, lookup
from analysis.engine import EngineSettings, Line, PositionEval, Score
from db.models import PositionEvaluation

SETTINGS = EngineSettings(depth=10, multipv=2)


class CountingEngine:
    """Stands in for Engine: counts how often the engine is really asked."""

    name = "FakeFish 1"

    def __init__(self):
        self.calls = 0

    def evaluate(self, board, settings):
        self.calls += 1
        return PositionEval(
            score=Score(cp=25),
            depth=settings.depth,
            lines=[
                Line(rank=1, score=Score(cp=25), pv=["e2e4", "e7e5"]),
                Line(rank=2, score=Score(mate=-3), pv=["f2f3"]),
            ],
        )


@pytest.fixture
def engine():
    return CountingEngine()


def test_second_lookup_comes_from_the_cache(session, engine):
    board = chess.Board()

    first = evaluate_cached(session, engine, board, SETTINGS)
    session.commit()
    second = evaluate_cached(session, engine, board, SETTINGS)

    assert engine.calls == 1
    assert second == first
    assert second.lines[1].score == Score(mate=-3)


def test_move_counters_do_not_matter(session, engine):
    evaluate_cached(session, engine, chess.Board(), SETTINGS)
    later = chess.Board("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 12 40")

    evaluate_cached(session, engine, later, SETTINGS)

    assert engine.calls == 1


def test_other_settings_or_engine_are_cached_separately(session, engine):
    board = chess.Board()
    evaluate_cached(session, engine, board, SETTINGS)

    evaluate_cached(session, engine, board, EngineSettings(depth=12, multipv=2))
    engine.name = "FakeFish 2"
    evaluate_cached(session, engine, board, SETTINGS)

    assert engine.calls == 3
    assert session.query(PositionEvaluation).count() == 3


def test_lookup_misses_unknown_positions(session):
    assert lookup(session, chess.Board(), "FakeFish 1", SETTINGS) is None
