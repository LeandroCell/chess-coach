import random
import sys
from pathlib import Path

import chess
import pytest

from analysis.bot import MAX_ELO, MIN_ELO
from analysis.engine import Engine, EngineUnavailable
from analysis.own_engine import (
    MAX_OWN_ELO,
    OWN_FLOOR,
    default_own_engine,
    depth_for,
    pick_own_move,
)

FAKE_ENGINE = [sys.executable, str(Path(__file__).with_name("fake_uci.py"))]


def test_depth_follows_the_measured_strength():
    assert depth_for(MIN_ELO) == 1
    assert depth_for(OWN_FLOOR) == 1
    assert depth_for(1500) == 2
    assert depth_for(1700) == 4
    assert depth_for(MAX_OWN_ELO) is None
    assert depth_for(MAX_ELO) is None


def test_missing_path_means_unavailable(monkeypatch):
    monkeypatch.setenv("OWN_ENGINE_PATH", "")
    with pytest.raises(EngineUnavailable, match="OWN_ENGINE_PATH"):
        default_own_engine()


def test_plays_legal_moves_and_blunders_only_low(monkeypatch):
    monkeypatch.setenv("CHESS_COACH_BOT_MOVETIME", "0.05")
    board = chess.Board()
    with Engine(FAKE_ENGINE) as engine:
        engine_move = pick_own_move(engine, board, OWN_FLOOR, random.Random(1))
        moves = {pick_own_move(engine, board, MIN_ELO, random.Random(seed)) for seed in range(12)}
    assert engine_move in board.legal_moves
    # The fake engine always plays the same move; random moves add others at 100 Elo.
    assert engine_move in moves and len(moves) > 1
