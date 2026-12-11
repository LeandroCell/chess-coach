"""Maia bots: human-like moves from the Maia networks, run in Lc0 (issue #64).

Maia (https://github.com/CSSLab/maia-chess, GPL-3.0) predicts the move a human of a given
rating would play. The nets maia-1100 ... maia-1900 are trained on Lichess games and are
meant to run with search disabled ("go nodes 1"). With VerboseMoveStats, Lc0 then reports
the net's probability for every legal move (the "P:" value), so the bot can pick from it.

The bot's Elo is meant on the Chess.com scale. Lichess ratings are higher at the low end;
CHESSCOM_TO_LICHESS holds the blitz rows of https://chessgoals.com/rating-comparison/
(survey based, checked 2026-12-11). maia-1100 (Lichess 1100) is therefore about Chess.com
515. Below that the bot still uses maia-1100 but samples from its probabilities instead of
playing the most likely move, the more randomly the lower the Elo. That part is a heuristic
and not calibrated against real ratings.

Config: LC0_PATH (the lc0 executable) and MAIA_WEIGHTS_DIR (folder with maia-XXXX.pb.gz,
default engines/maia in the repository).
"""

import os
import random
import re
from pathlib import Path
from typing import Self

import chess
import chess.engine

from analysis.engine import EngineUnavailable

REPO_DIR = Path(__file__).resolve().parents[2]
DEFAULT_WEIGHTS_DIR = REPO_DIR / "engines" / "maia"

# (Chess.com blitz, Lichess blitz), from ChessGoals.
CHESSCOM_TO_LICHESS = [
    (500, 1090),
    (600, 1160),
    (800, 1290),
    (900, 1360),
    (1100, 1490),
    (1150, 1525),
    (1400, 1685),
    (1450, 1720),
    (1700, 1885),
    (1750, 1915),
]

# Sampling temperature at the lowest Elo (100); 0 at the weakest net's own rating.
MAX_TEMPERATURE = 2.0
MIN_ELO = 100

_WEIGHTS = re.compile(r"^maia-(\d{4})\.pb\.gz$")
# "e2e4  (322 ) N:       0 (+ 0) (P: 50.12%) ..." -> move and probability in percent
_POLICY = re.compile(r"^([a-h][1-8][a-h][1-8][qrbn]?)\s+\(\s*\d+\s*\).*?\(P:\s*([\d.]+)%\)")


def _interpolate(points: list[tuple[float, float]], x: float) -> float:
    """Linear between neighbouring points, extended with the outermost segments."""
    if x <= points[0][0]:
        (x0, y0), (x1, y1) = points[0], points[1]
    elif x >= points[-1][0]:
        (x0, y0), (x1, y1) = points[-2], points[-1]
    else:
        (x0, y0), (x1, y1) = next(
            (a, b) for a, b in zip(points, points[1:], strict=False) if a[0] <= x <= b[0]
        )
    return y0 + (x - x0) * (y1 - y0) / (x1 - x0)


def lichess_rating(chesscom: float) -> float:
    """Lichess blitz rating for a Chess.com blitz rating."""
    return _interpolate(CHESSCOM_TO_LICHESS, chesscom)


def chesscom_rating(lichess: float) -> float:
    """Chess.com blitz rating for a Lichess blitz rating."""
    return _interpolate([(y, x) for x, y in CHESSCOM_TO_LICHESS], lichess)


def weights_dir() -> Path:
    value = os.environ.get("MAIA_WEIGHTS_DIR", "").strip()
    return Path(value) if value else DEFAULT_WEIGHTS_DIR


def available_levels(directory: Path | None = None) -> dict[int, Path]:
    """Maia nets found on disk, by Lichess rating."""
    directory = directory or weights_dir()
    if not directory.is_dir():
        return {}
    levels = {}
    for path in directory.iterdir():
        match = _WEIGHTS.match(path.name)
        if match:
            levels[int(match.group(1))] = path
    return dict(sorted(levels.items()))


def max_elo(levels: dict[int, Path]) -> int | None:
    """Highest Chess.com Elo the Maia bots cover (the strongest net's rating)."""
    return round(chesscom_rating(max(levels))) if levels else None


def plan(elo: int, levels: dict[int, Path]) -> tuple[int, float] | None:
    """(net rating, sampling temperature) for a Chess.com Elo; None above the Maia range."""
    if not levels or elo > max_elo(levels):
        return None
    target = lichess_rating(elo)
    level = min(levels, key=lambda rating: (abs(rating - target), rating))
    weakest = min(levels)
    floor = chesscom_rating(weakest)
    temperature = 0.0
    if elo < floor:
        share = (floor - elo) / (floor - MIN_ELO)
        temperature = MAX_TEMPERATURE * min(max(share, 0.0), 1.0)
    return level, temperature


def parse_policy(strings: list[str]) -> dict[str, float]:
    """Move -> probability (0-1) from Lc0's VerboseMoveStats info strings."""
    policy = {}
    for text in strings:
        match = _POLICY.match(text.strip())
        if match:
            policy[match.group(1)] = float(match.group(2)) / 100
    return policy


def choose(policy: dict[str, float], temperature: float, rng: random.Random) -> str:
    """Most likely move at temperature 0, else a sample from p^(1/temperature)."""
    moves = sorted(policy, key=lambda move: (-policy[move], move))
    if temperature <= 0:
        return moves[0]
    # A small floor keeps moves the net rates at 0.00 % possible at high temperature.
    weights = [max(policy[move], 1e-4) ** (1 / temperature) for move in moves]
    return rng.choices(moves, weights=weights)[0]


def lc0_command() -> str:
    path = os.environ.get("LC0_PATH", "").strip()
    if not path:
        raise EngineUnavailable("LC0_PATH is not set (see backend/.env.example)")
    return path


class Maia:
    """A running Lc0 process that loads Maia nets on demand. Use as a context manager."""

    def __init__(self, command: str | list[str], levels: dict[int, Path]):
        self.command = command
        self.levels = levels
        self._engine: chess.engine.SimpleEngine | None = None
        self._weights: Path | None = None

    def __enter__(self) -> Self:
        if not self.levels:
            raise EngineUnavailable(f"no Maia nets (maia-XXXX.pb.gz) in {weights_dir()}")
        try:
            self._engine = chess.engine.SimpleEngine.popen_uci(self.command)
            self._engine.configure({"VerboseMoveStats": True})
        except (OSError, chess.engine.EngineError) as error:
            raise EngineUnavailable(f"could not start Lc0 {self.command!r}: {error}") from error
        return self

    def __exit__(self, *exc_info) -> None:
        if self._engine is not None:
            self._engine.quit()
            self._engine = None

    def policy(self, board: chess.Board, level: int) -> tuple[dict[str, float], str | None]:
        """Move probabilities of the net and Lc0's own choice (its bestmove)."""
        if self._engine is None:
            raise RuntimeError("Maia is not running; use it as a context manager")
        weights = self.levels[level]
        if weights != self._weights:
            self._engine.configure({"WeightsFile": str(weights)})
            self._weights = weights
        strings: list[str] = []
        best = None
        with self._engine.analysis(board, chess.engine.Limit(nodes=1)) as analysis:
            for info in analysis:
                if "string" in info:
                    strings.append(info["string"])
            if analysis.info.get("pv"):
                best = analysis.info["pv"][0].uci()
        legal = {move.uci() for move in board.legal_moves}
        policy = {move: p for move, p in parse_policy(strings).items() if move in legal}
        return policy, best

    def move(
        self, board: chess.Board, elo: int, rng: random.Random | None = None
    ) -> chess.Move | None:
        """Maia's move for a Chess.com Elo, or None if the Elo is above the Maia range."""
        chosen = plan(elo, self.levels)
        if chosen is None:
            return None
        level, temperature = chosen
        policy, best = self.policy(board, level)
        if policy:
            return chess.Move.from_uci(choose(policy, temperature, rng or random.Random()))
        if best:
            return chess.Move.from_uci(best)
        raise EngineUnavailable("Lc0 returned no move")


def default_maia() -> Maia:
    return Maia(lc0_command(), available_levels())
