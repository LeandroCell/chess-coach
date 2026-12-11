"""Theory line per opening: the named book line, continued with Stockfish (issue #73).

The Lichess opening list names lines of often only 3-5 plies. Each named line that occurs in
the stored games is continued up to THEORY_PLIES with the engine's best move, one position at
a time, through the evaluation cache with the analysis settings (positions from analysed
games are reused). This is computer theory, not master practice; the contract marks these
moves with book: false.

Runs in the background at start and after each import, once per line; switched off with
CHESS_COACH_OPENING_THEORY=0 (tests do that by default).
"""

import logging
import os
import threading
from collections.abc import Callable

import chess
from sqlalchemy import select
from sqlalchemy.orm import Session

from analysis.cache import evaluate_cached
from analysis.engine import Engine, EngineSettings, EngineUnavailable, analysis_settings
from db.models import Game, OpeningTheory

logger = logging.getLogger(__name__)

THEORY_PLIES = 20
_running = threading.Lock()  # startup and import may both start a run


def enabled() -> bool:
    return os.environ.get("CHESS_COACH_OPENING_THEORY", "1") != "0"


def continuation(
    session: Session, engine: Engine, line: list[str], settings: EngineSettings
) -> list[str]:
    """Best moves after the book line until THEORY_PLIES or the game is over (UCI)."""
    board = chess.Board()
    for uci in line:
        board.push_uci(uci)
    moves: list[str] = []
    while len(line) + len(moves) < THEORY_PLIES and not board.is_game_over():
        best = evaluate_cached(session, engine, board, settings).best_move
        if best is None:
            break
        moves.append(best)
        board.push_uci(best)
    return moves


def pending_lines(session: Session) -> list[str]:
    """Named lines of stored games that have no continuation yet."""
    known = select(OpeningTheory.line)
    return list(
        session.scalars(
            select(Game.opening_line)
            .where(Game.opening_line.is_not(None), Game.opening_line.not_in(known))
            .distinct()
            .order_by(Game.opening_line)
        )
    )


def fill_theory(session_factory, engine_factory: Callable[[], Engine]) -> int:
    """Compute the missing continuations, one commit per line. Returns how many."""
    if not enabled():
        return 0
    with _running:
        with session_factory() as session:
            lines = pending_lines(session)
            if not lines:
                return 0
            settings = analysis_settings()
            try:
                with engine_factory() as engine:
                    for line in lines:
                        moves = continuation(session, engine, line.split(), settings)
                        session.add(
                            OpeningTheory(
                                line=line,
                                moves=" ".join(moves),
                                engine=engine.name,
                                settings=settings.key(),
                            )
                        )
                        session.commit()
            except EngineUnavailable as error:
                logger.info("no opening theory: %s", error)
                return 0
    logger.info("computed the theory of %d openings", len(lines))
    return len(lines)


def run_fill_theory(session_factory, engine_factory: Callable[[], Engine]) -> None:
    """Background entry point: never raises."""
    try:
        fill_theory(session_factory, engine_factory)
    except Exception:
        logger.exception("computing opening theory failed")
