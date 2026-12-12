import random

import chess
import pytest

from analysis.bot import MAX_ELO, STOCKFISH_MIN_ELO, blunder_chance, pick_move, temperature
from analysis.engine import Engine
from tests.test_analysis_api import FAKE_ENGINE, START_FEN

# White to move; the fake engine scores material, so Rxa8 is clearly best.
WIN_ROOK = "r5k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1"


@pytest.fixture
def engine():
    with Engine(FAKE_ENGINE) as running:
        yield running


def test_temperature_falls_with_elo():
    assert temperature(100) > temperature(800) > temperature(STOCKFISH_MIN_ELO - 1) > 0


def test_blunders_only_below_the_floor():
    assert blunder_chance(100, STOCKFISH_MIN_ELO) == 0.5
    assert 0 < blunder_chance(800, STOCKFISH_MIN_ELO) < 0.5
    assert blunder_chance(STOCKFISH_MIN_ELO, STOCKFISH_MIN_ELO) == 0.0


def test_weak_bot_plays_several_moves_but_mostly_the_good_one(engine):
    board = chess.Board(WIN_ROOK)
    rng = random.Random(1)

    moves = [pick_move(engine, board, 1200, rng).uci() for _ in range(40)]

    assert all(chess.Move.from_uci(move) in board.legal_moves for move in moves)
    assert moves.count("a1a8") > len(moves) / 2


def test_lowest_elo_plays_almost_at_random(engine):
    board = chess.Board(WIN_ROOK)
    rng = random.Random(1)

    moves = {pick_move(engine, board, 100, rng).uci() for _ in range(40)}

    assert len(moves) >= 4


def test_strong_bot_uses_the_engine_move(engine):
    board = chess.Board(START_FEN)

    move = pick_move(engine, board, 2000)

    assert move.uci() == "a2a3"  # fake engine: first move in UCI order


def test_top_level_plays_without_strength_limit(engine, monkeypatch):
    seen = {}
    real_play = engine.play

    def play(board, limit, options=None):
        seen.update(options or {})
        return real_play(board, limit, options)

    monkeypatch.setattr(engine, "play", play)
    pick_move(engine, chess.Board(START_FEN), MAX_ELO)
    assert seen == {"UCI_LimitStrength": False}
