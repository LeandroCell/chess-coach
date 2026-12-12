"""Bot moves with adjustable strength (issue #37).

From STOCKFISH_MIN_ELO up, Stockfish limits itself (UCI_LimitStrength + UCI_Elo). Stockfish
calibrates UCI_Elo against CCRL Blitz ratings and accepts 1320-3190 (src/search.h). MAX_ELO
(3200) means no limit at all: full Stockfish, far stronger than 3200. Below 1320, the bot
looks at several engine lines and picks one at random, weighted so that moves losing more
win chance are less likely; the lower the Elo, the flatter the weights. On top of that it
sometimes plays any legal move (blunder_chance), so low levels really hang pieces. That
part is a rough heuristic, not calibrated against human ratings.
"""

import math
import os
import random

import chess
import chess.engine

from analysis.engine import Engine, EngineSettings
from analysis.scoring import win_percent

STOCKFISH_MIN_ELO = 1320
STOCKFISH_MAX_ELO = 3190
MIN_ELO = 100
# Highest selectable level: Stockfish without strength limit.
MAX_ELO = 3200
# Share of random legal moves at MIN_ELO; falls linearly to 0 at the level's floor.
MAX_BLUNDER = 0.5

# Below STOCKFISH_MIN_ELO: candidate lines and search depth.
WEAK_CANDIDATES = 8
WEAK_DEPTH = 8
# Temperature in win-percent points: 100 Elo plays almost at random among the candidates,
# just below 1320 the best move clearly dominates.
TEMPERATURE_AT_MIN = 25.0
TEMPERATURE_AT_STOCKFISH = 3.0


def bot_move_time() -> float:
    value = os.environ.get("CHESS_COACH_BOT_MOVETIME", "").strip()
    return float(value) if value else 0.5


def temperature(elo: int) -> float:
    """Linear between MIN_ELO and STOCKFISH_MIN_ELO."""
    share = (elo - MIN_ELO) / (STOCKFISH_MIN_ELO - MIN_ELO)
    share = min(max(share, 0.0), 1.0)
    return TEMPERATURE_AT_MIN + share * (TEMPERATURE_AT_STOCKFISH - TEMPERATURE_AT_MIN)


def blunder_chance(elo: int, floor: int) -> float:
    """Chance of a random legal move: MAX_BLUNDER at MIN_ELO, 0 from floor up."""
    if elo >= floor:
        return 0.0
    share = (floor - elo) / (floor - MIN_ELO)
    return MAX_BLUNDER * min(max(share, 0.0), 1.0)


def random_move(board: chess.Board, rng: random.Random) -> chess.Move:
    return rng.choice(sorted(board.legal_moves, key=chess.Move.uci))


def pick_weak_move(engine: Engine, board: chess.Board, elo: int, rng: random.Random) -> chess.Move:
    if rng.random() < blunder_chance(elo, STOCKFISH_MIN_ELO):
        return random_move(board, rng)
    settings = EngineSettings(depth=WEAK_DEPTH, multipv=WEAK_CANDIDATES)
    result = engine.evaluate(board, settings, options={"UCI_LimitStrength": False})
    white = board.turn == chess.WHITE
    lines = [line for line in result.lines if line.pv]
    # Win chance of the side to move after each candidate.
    chances = [win_percent(line.score, white) for line in lines]
    if not white:
        chances = [100 - chance for chance in chances]
    best = max(chances)
    weights = [math.exp(-(best - chance) / temperature(elo)) for chance in chances]
    line = rng.choices(lines, weights=weights)[0]
    return chess.Move.from_uci(line.pv[0])


def pick_move(
    engine: Engine, board: chess.Board, elo: int, rng: random.Random | None = None
) -> chess.Move:
    """A legal move for the side to move, played at roughly the given Elo."""
    rng = rng or random.Random()
    if elo >= MAX_ELO:
        limit = chess.engine.Limit(time=bot_move_time())
        return engine.play(board, limit, {"UCI_LimitStrength": False})
    if elo >= STOCKFISH_MIN_ELO and engine.supports("UCI_LimitStrength", "UCI_Elo"):
        options = {"UCI_LimitStrength": True, "UCI_Elo": min(elo, STOCKFISH_MAX_ELO)}
        return engine.play(board, chess.engine.Limit(time=bot_move_time()), options)
    return pick_weak_move(engine, board, elo, rng)
