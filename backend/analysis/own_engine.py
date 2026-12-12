"""Our own Rust engine (engine/) as a bot opponent (roadmap phase 6).

It is started like Stockfish, as an external UCI process from OWN_ENGINE_PATH (the release
build of engine/, `cargo build --release`). It has no strength options, so the bot Elo
picks a search depth. The depths were measured against Stockfish with UCI_LimitStrength
(workflow engine-match, 60 games each, 10 s + 0.1 s, 2026-12-12): depth 1 about 1230,
depth 2 about 1510, depth 4 about 1740, no limit about 1770 on Stockfish's UCI_Elo scale
(the scale the Stockfish bot uses as well). Depth 3 and depths beyond 4 measured no
stronger, within the error of about 100 Elo. Below depth 1's strength random moves are
added (blunder_chance); above MAX_OWN_ELO the engine plays at full strength.
"""

import os
import random

import chess
import chess.engine

from analysis.bot import blunder_chance, bot_move_time, random_move
from analysis.engine import Engine, EngineUnavailable

# Measured strength per search depth (None = no depth limit), weakest first.
STRENGTH = [(1230, 1), (1510, 2), (1740, 4), (1770, None)]
OWN_FLOOR = STRENGTH[0][0]
MAX_OWN_ELO = STRENGTH[-1][0]


def own_engine_command() -> str:
    path = os.environ.get("OWN_ENGINE_PATH", "").strip()
    if not path:
        raise EngineUnavailable("OWN_ENGINE_PATH is not set (see backend/.env.example)")
    return path


def default_own_engine() -> Engine:
    return Engine(own_engine_command())


def depth_for(elo: int) -> int | None:
    """Depth whose measured strength is nearest to this Elo; None = no depth limit."""
    return min(STRENGTH, key=lambda entry: abs(entry[0] - elo))[1]


def pick_own_move(
    engine: Engine, board: chess.Board, elo: int, rng: random.Random | None = None
) -> chess.Move:
    """A legal move from our engine, played at roughly the given Elo."""
    rng = rng or random.Random()
    if rng.random() < blunder_chance(elo, OWN_FLOOR):
        return random_move(board, rng)
    return engine.play(board, chess.engine.Limit(time=bot_move_time(), depth=depth_for(elo)))
