import sys
from pathlib import Path

import chess
import pytest

from analysis.engine import (
    Engine,
    EngineSettings,
    EngineUnavailable,
    Score,
    analysis_settings,
    engine_command,
    quick_settings,
)

FAKE_ENGINE = [sys.executable, str(Path(__file__).with_name("fake_uci.py"))]


@pytest.fixture(scope="module")
def engine():
    with Engine(FAKE_ENGINE, threads=1, hash_mb=16) as running:
        yield running


def test_reports_engine_name(engine):
    assert engine.name == "FakeFish 1"


def test_returns_multipv_lines_from_whites_point_of_view(engine):
    # Black to move, White is a rook up: scores stay positive for White.
    board = chess.Board("4k3/8/8/8/8/8/8/R3K3 b - - 0 1")

    result = engine.evaluate(board, EngineSettings(depth=5, multipv=2))

    assert result.depth == 5
    assert [line.rank for line in result.lines] == [1, 2]
    assert result.score == Score(cp=500)
    assert all(line.score == Score(cp=500) for line in result.lines)
    assert result.best_move == result.lines[0].pv[0]
    assert all(chess.Move.from_uci(line.pv[0]) in board.legal_moves for line in result.lines)


def test_multipv_is_capped_by_the_number_of_legal_moves(engine):
    board = chess.Board("7k/R7/5K2/8/8/8/8/8 b - - 0 1")  # only Kg8 is legal

    result = engine.evaluate(board, EngineSettings(depth=3, multipv=3))

    assert len(result.lines) == 1


def test_mate_scores_are_from_whites_point_of_view(engine):
    board = chess.Board("6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1")  # Ra8 mates

    result = engine.evaluate(board, EngineSettings(depth=2, multipv=1))

    assert result.lines[0].pv[0] == "a1a8"
    assert result.score == Score(mate=1)


def test_game_over_positions_skip_the_engine(engine):
    mated = chess.Board("R5k1/5ppp/8/8/8/8/8/6K1 b - - 1 1")
    stalemate = chess.Board("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1")

    assert engine.evaluate(mated, EngineSettings()).score == Score(mate=0)
    assert engine.evaluate(stalemate, EngineSettings()).score == Score(cp=0)
    assert engine.evaluate(mated, EngineSettings()).best_move is None


def test_engine_is_stopped_after_the_with_block():
    with Engine(FAKE_ENGINE) as running:
        process = running._engine
    assert running._engine is None
    assert process.protocol.returncode.done()


def test_missing_engine_binary_raises_unavailable(tmp_path):
    with pytest.raises(EngineUnavailable), Engine(str(tmp_path / "no-such-engine")):
        pass


def test_engine_command_needs_stockfish_path(monkeypatch):
    monkeypatch.delenv("STOCKFISH_PATH", raising=False)
    with pytest.raises(EngineUnavailable):
        engine_command()
    monkeypatch.setenv("STOCKFISH_PATH", "/opt/stockfish")
    assert engine_command() == "/opt/stockfish"


def test_settings_from_environment(monkeypatch):
    for name in ["ANALYSIS_DEPTH", "ANALYSIS_NODES", "ANALYSIS_MULTIPV", "EVAL_DEPTH"]:
        monkeypatch.delenv(f"CHESS_COACH_{name}", raising=False)
    assert analysis_settings() == EngineSettings(depth=18, multipv=2)
    assert quick_settings() == EngineSettings(depth=12, multipv=1)

    monkeypatch.setenv("CHESS_COACH_ANALYSIS_NODES", "500000")
    monkeypatch.setenv("CHESS_COACH_ANALYSIS_MULTIPV", "3")
    assert analysis_settings() == EngineSettings(depth=None, nodes=500000, multipv=3)
    assert analysis_settings().key() == "nodes=500000;multipv=3"


def test_settings_need_exactly_one_limit():
    with pytest.raises(ValueError):
        EngineSettings(depth=10, nodes=1000)
    with pytest.raises(ValueError):
        EngineSettings(depth=None, nodes=None)
