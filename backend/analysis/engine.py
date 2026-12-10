"""Stockfish worker: runs a UCI engine through python-chess and returns plain evaluations.

Settings come from environment variables (see backend/.env.example). The engine process is
started and stopped with a context manager, so no process outlives its `with` block.
"""

import os
import threading
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass, field
from typing import Self

import chess
import chess.engine


class EngineUnavailable(RuntimeError):
    """No engine path configured, or the engine could not be started."""


@dataclass(frozen=True)
class Score:
    """Engine score from White's point of view: exactly one of cp or mate (as in the contract).

    mate > 0: White mates in n; mate < 0: Black mates in n; mate = 0: side to move is mated.
    """

    cp: int | None = None
    mate: int | None = None

    def __post_init__(self) -> None:
        if (self.cp is None) == (self.mate is None):
            raise ValueError("exactly one of cp or mate must be set")

    @classmethod
    def from_pov(cls, score: chess.engine.PovScore) -> Self:
        white = score.white()
        if white.is_mate():
            return cls(mate=white.mate())
        return cls(cp=white.score())

    def as_dict(self) -> dict[str, int]:
        return {"cp": self.cp} if self.cp is not None else {"mate": self.mate}


@dataclass(frozen=True)
class Line:
    """One MultiPV line: rank 1 is the best move."""

    rank: int
    score: Score
    pv: list[str]  # UCI moves


@dataclass(frozen=True)
class PositionEval:
    """Evaluation of one position. `lines` is empty when the game is already over."""

    score: Score
    depth: int
    lines: list[Line] = field(default_factory=list)

    @property
    def best_move(self) -> str | None:
        return self.lines[0].pv[0] if self.lines and self.lines[0].pv else None


@dataclass(frozen=True)
class EngineSettings:
    """Search settings. Exactly one of depth or nodes limits the search."""

    depth: int | None = 18
    nodes: int | None = None
    multipv: int = 2

    def __post_init__(self) -> None:
        if (self.depth is None) == (self.nodes is None):
            raise ValueError("set exactly one of depth or nodes")
        if self.multipv < 1:
            raise ValueError("multipv must be at least 1")

    def limit(self) -> chess.engine.Limit:
        return chess.engine.Limit(depth=self.depth, nodes=self.nodes)

    def key(self) -> str:
        """Short text for the evaluation cache key, e.g. 'depth=18;multipv=2'."""
        limit = f"depth={self.depth}" if self.depth is not None else f"nodes={self.nodes}"
        return f"{limit};multipv={self.multipv}"


def _env_int(name: str) -> int | None:
    value = os.environ.get(name)
    return int(value) if value else None


def analysis_settings() -> EngineSettings:
    """Settings for full game analysis: accurate, run in the background."""
    nodes = _env_int("CHESS_COACH_ANALYSIS_NODES")
    depth = None if nodes else (_env_int("CHESS_COACH_ANALYSIS_DEPTH") or 18)
    return EngineSettings(
        depth=depth, nodes=nodes, multipv=_env_int("CHESS_COACH_ANALYSIS_MULTIPV") or 2
    )


def quick_settings() -> EngineSettings:
    """Settings for single positions (/api/evaluate): fast rather than deep."""
    return EngineSettings(depth=_env_int("CHESS_COACH_EVAL_DEPTH") or 12, multipv=1)


def engine_command() -> str | list[str]:
    path = os.environ.get("STOCKFISH_PATH")
    if not path:
        raise EngineUnavailable("STOCKFISH_PATH is not set (see backend/.env.example)")
    return path


def game_over_eval(board: chess.Board) -> PositionEval | None:
    """Positions without legal moves are scored without asking the engine."""
    if board.is_checkmate():
        return PositionEval(score=Score(mate=0), depth=0)
    if board.is_stalemate() or board.is_insufficient_material():
        return PositionEval(score=Score(cp=0), depth=0)
    return None


class Engine:
    """A running UCI engine. Use as a context manager:

    with Engine(engine_command()) as engine:
        result = engine.evaluate(board, analysis_settings())
    """

    def __init__(
        self, command: str | list[str], threads: int | None = None, hash_mb: int | None = None
    ):
        self.command = command
        self.threads = threads if threads is not None else _env_int("CHESS_COACH_ENGINE_THREADS")
        self.hash_mb = hash_mb if hash_mb is not None else _env_int("CHESS_COACH_ENGINE_HASH_MB")
        self._engine: chess.engine.SimpleEngine | None = None

    def __enter__(self) -> Self:
        try:
            self._engine = chess.engine.SimpleEngine.popen_uci(self.command)
        except (OSError, chess.engine.EngineError) as error:
            raise EngineUnavailable(f"could not start engine {self.command!r}: {error}") from error
        options = {}
        if self.threads:
            options["Threads"] = self.threads
        if self.hash_mb:
            options["Hash"] = self.hash_mb
        options = {k: v for k, v in options.items() if k in self._engine.options}
        if options:
            self._engine.configure(options)
        return self

    def __exit__(self, *exc_info) -> None:
        if self._engine is not None:
            self._engine.quit()
            self._engine = None

    @property
    def name(self) -> str:
        """Engine name and version as the engine reports it, e.g. 'Stockfish 19'."""
        return self._running().id.get("name", "unknown engine")

    def supports(self, *names: str) -> bool:
        """Whether the engine offers all these UCI options."""
        return all(name in self._running().options for name in names)

    def evaluate(
        self, board: chess.Board, settings: EngineSettings, options: dict | None = None
    ) -> PositionEval:
        """`options` are set for this search only; options the engine lacks are skipped."""
        over = game_over_eval(board)
        if over is not None:
            return over
        infos = self._running().analyse(
            board,
            settings.limit(),
            multipv=min(settings.multipv, board.legal_moves.count()),
            options=self._supported(options),
        )
        lines = [
            Line(
                rank=info.get("multipv", rank),
                score=Score.from_pov(info["score"]),
                pv=[move.uci() for move in info.get("pv", [])],
            )
            for rank, info in enumerate(infos, start=1)
            if "score" in info
        ]
        lines.sort(key=lambda line: line.rank)
        depth = max((info.get("depth", 0) for info in infos), default=0)
        return PositionEval(score=lines[0].score, depth=depth, lines=lines)

    def play(
        self, board: chess.Board, limit: chess.engine.Limit, options: dict | None = None
    ) -> chess.Move:
        """The engine's move; `options` are set for this search only."""
        result = self._running().play(board, limit, options=self._supported(options))
        if result.move is None:
            raise RuntimeError("engine returned no move")
        return result.move

    def _supported(self, options: dict | None) -> dict:
        engine_options = self._running().options
        return {k: v for k, v in (options or {}).items() if k in engine_options}

    def _running(self) -> chess.engine.SimpleEngine:
        if self._engine is None:
            raise RuntimeError("engine is not running; use it inside a with block")
        return self._engine


class SharedEngine:
    """One long-running engine for quick requests (/api/evaluate).

    Started on first use and reused, so a request does not pay for starting Stockfish. One
    request uses it at a time. After an error it is stopped and started again next time.
    """

    def __init__(self, factory: Callable[[], Engine]):
        self._factory = factory
        self._engine: Engine | None = None
        self._lock = threading.Lock()

    @contextmanager
    def use(self) -> Iterator[Engine]:
        with self._lock:
            if self._engine is None:
                self._engine = self._factory().__enter__()
            try:
                yield self._engine
            except Exception:
                self._stop()
                raise

    def close(self) -> None:
        with self._lock:
            self._stop()

    def _stop(self) -> None:
        if self._engine is not None:
            engine, self._engine = self._engine, None
            engine.__exit__(None, None, None)
