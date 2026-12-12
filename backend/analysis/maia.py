"""Maia bots: human-like moves from the Maia networks, run in Lc0 (issue #64).

Maia (https://github.com/CSSLab/maia-chess, GPL-3.0) predicts the move a human of a given
rating would play. The nets maia-1100 ... maia-1900 are trained on Lichess games and are
meant to run with search disabled ("go nodes 1"). With VerboseMoveStats, Lc0 then reports
the net's probability for every legal move (the "P:" value), so the bot can pick from it.

The bot's Elo is meant on the Chess.com scale. Lichess ratings are higher at the low end
(conversion in analysis/rating_scale.py), so maia-1100 (Lichess 1100) is about Chess.com
515. The bot draws its move from the net's probabilities (temperature 1) instead of always
playing the most likely one: the net predicts how often humans of that rating play each
move, and always taking the top move plays the same game every time. Towards the strongest
net the draw gets sharper (MIN_TEMPERATURE), because the raw policy leaves free pieces too
often for those ratings. Below 515 it still uses maia-1100, samples more flatly and
sometimes plays any legal move (analysis.bot.blunder_chance), the more often the lower the
Elo. All of this is a heuristic and not calibrated against real ratings.

Config: LC0_PATH (the lc0 executable) and MAIA_WEIGHTS_DIR (folder with maia-XXXX.pb.gz,
default engines/maia in the repository).
"""

import os
import random
import re
from pathlib import Path
from typing import NamedTuple, Self

import chess
import chess.engine

from analysis.bot import blunder_chance, random_move
from analysis.engine import EngineUnavailable
from analysis.rating_scale import chesscom_rating, lichess_rating

REPO_DIR = Path(__file__).resolve().parents[2]
DEFAULT_WEIGHTS_DIR = REPO_DIR / "engines" / "maia"

# Sampling temperature: the net's own probabilities at the weakest net, sharper up to the
# strongest (Maia's policy alone misses free pieces too often for a 1700 player), flatter
# below the weakest net down to 100.
TEMPERATURE = 1.0
MIN_TEMPERATURE = 0.6
MAX_TEMPERATURE = 2.0
MIN_ELO = 100

_WEIGHTS = re.compile(r"^maia-(\d{4})\.pb\.gz$")
# "e2e4  (322 ) N:       0 (+ 0) (P: 50.12%) ..." -> move and probability in percent
_POLICY = re.compile(r"^([a-h][1-8][a-h][1-8][qrbn]?)\s+\(\s*\d+\s*\).*?\(P:\s*([\d.]+)%\)")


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


class Plan(NamedTuple):
    level: int  # net rating (Lichess)
    temperature: float
    blunder: float  # chance of a random legal move instead of the net's choice


def plan(elo: int, levels: dict[int, Path]) -> Plan | None:
    """How Maia plays a Chess.com Elo; None above the Maia range."""
    if not levels or elo > max_elo(levels):
        return None
    target = lichess_rating(elo)
    level = min(levels, key=lambda rating: (abs(rating - target), rating))
    floor = round(chesscom_rating(min(levels)))
    top = max_elo(levels)
    temperature = TEMPERATURE
    if elo > floor and top > floor:
        temperature -= (elo - floor) / (top - floor) * (TEMPERATURE - MIN_TEMPERATURE)
    if elo < floor:
        share = min(max((floor - elo) / (floor - MIN_ELO), 0.0), 1.0)
        temperature += share * (MAX_TEMPERATURE - TEMPERATURE)
    return Plan(level, temperature, blunder_chance(elo, floor))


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
        self._game: object = object()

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
            # Lc0 loads a new WeightsFile only at "ucinewgame"; python-chess sends that when
            # the game object changes. Without it every level played like the first net.
            self._game = object()
        strings: list[str] = []
        best = None
        limit = chess.engine.Limit(nodes=1)
        with self._engine.analysis(board, limit, game=self._game) as analysis:
            for info in analysis:
                if "string" in info:
                    strings.append(info["string"])
            if analysis.info.get("pv"):
                best = analysis.info["pv"][0].uci()
        legal = {move.uci() for move in board.legal_moves}
        policy = {move: p for move, p in parse_policy(strings).items() if move in legal}
        return policy, best

    def move(
        self,
        board: chess.Board,
        elo: int,
        rng: random.Random | None = None,
        clamp: bool = False,
    ) -> chess.Move | None:
        """Maia's move for a Chess.com Elo, or None if the Elo is above the Maia range.

        With clamp, an Elo above the range plays like the strongest net instead.
        """
        if clamp:
            elo = min(elo, max_elo(self.levels) or elo)
        chosen = plan(elo, self.levels)
        if chosen is None:
            return None
        rng = rng or random.Random()
        if rng.random() < chosen.blunder:
            return random_move(board, rng)
        policy, best = self.policy(board, chosen.level)
        if policy:
            return chess.Move.from_uci(choose(policy, chosen.temperature, rng))
        if best:
            return chess.Move.from_uci(best)
        raise EngineUnavailable("Lc0 returned no move")


def default_maia() -> Maia:
    return Maia(lc0_command(), available_levels())
