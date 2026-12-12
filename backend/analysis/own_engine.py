"""Our own Rust engine (engine/) as a bot opponent (roadmap phase 6).

It is started like Stockfish, as an external UCI process from OWN_ENGINE_PATH (the release
build of engine/, `cargo build --release`). It has no strength options, so the bot Elo
limits its search depth, and low levels add random moves (blunder_chance) as for the other
engines. The mapping is a rough guess until the engine's strength has been measured
against Stockfish (roadmap: matches against limited Stockfish). At MAX_ELO it thinks for
CHESS_COACH_BOT_MOVETIME without a depth limit.
"""

import os
import random

import chess
import chess.engine

from analysis.bot import MAX_ELO, MIN_ELO, blunder_chance, bot_move_time, random_move
from analysis.engine import Engine, EngineUnavailable

# Below this Elo the engine sometimes plays a random legal move.
OWN_FLOOR = 800
# Search depth grows by one ply per ELO_PER_PLY, from 1 at MIN_ELO up to MAX_DEPTH.
ELO_PER_PLY = 300
MAX_DEPTH = 10


def own_engine_command() -> str:
    path = os.environ.get("OWN_ENGINE_PATH", "").strip()
    if not path:
        raise EngineUnavailable("OWN_ENGINE_PATH is not set (see backend/.env.example)")
    return path


def default_own_engine() -> Engine:
    return Engine(own_engine_command())


def depth_for(elo: int) -> int | None:
    """Search depth for this Elo; None (no depth limit) at MAX_ELO."""
    if elo >= MAX_ELO:
        return None
    return min(MAX_DEPTH, 1 + max(elo - MIN_ELO, 0) // ELO_PER_PLY)


def pick_own_move(
    engine: Engine, board: chess.Board, elo: int, rng: random.Random | None = None
) -> chess.Move:
    """A legal move from our engine, played at roughly the given Elo."""
    rng = rng or random.Random()
    if rng.random() < blunder_chance(elo, OWN_FLOOR):
        return random_move(board, rng)
    return engine.play(board, chess.engine.Limit(time=bot_move_time(), depth=depth_for(elo)))
