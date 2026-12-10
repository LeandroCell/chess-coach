"""Analysis jobs: queue a game, then evaluate every position in the background.

Only one analysis runs at a time (Stockfish already uses the CPU fully). Progress is
committed after every position, so GET .../analysis/status can show it.
"""

import logging
import threading
from collections.abc import Callable

import chess
from sqlalchemy.orm import Session, sessionmaker

from analysis.cache import evaluate_cached
from analysis.engine import Engine, EngineSettings, analysis_settings, engine_command
from analysis.report import build_report
from db.models import Game, GameAnalysis, utcnow

log = logging.getLogger(__name__)

_JOB_LOCK = threading.Lock()

EngineFactory = Callable[[], Engine]


def default_engine() -> Engine:
    return Engine(engine_command())


def request_analysis(session: Session, game: Game) -> tuple[GameAnalysis, bool]:
    """Queue the game unless it is already queued, running or done (idempotent).

    A failed analysis is queued again. Returns the row and whether a job must be started.
    """
    analysis = game.analysis
    if analysis is not None and analysis.status != "failed":
        return analysis, False
    if analysis is None:
        analysis = GameAnalysis(game=game)
        session.add(analysis)
    analysis.status = "queued"
    analysis.plies_total = game.ply_count
    analysis.plies_done = 0
    analysis.error = None
    analysis.result = None
    analysis.requested_at = utcnow()
    analysis.finished_at = None
    session.commit()
    return analysis, True


def run_analysis(
    session_factory: sessionmaker,
    engine_factory: EngineFactory,
    game_id: str,
    settings: EngineSettings | None = None,
) -> None:
    settings = settings or analysis_settings()
    with _JOB_LOCK, session_factory() as session:
        analysis = session.get(GameAnalysis, game_id)
        if analysis is None or analysis.status != "queued":
            return
        analysis.status = "running"
        session.commit()
        try:
            game = analysis.game
            board = chess.Board(game.initial_fen)
            with engine_factory() as engine:
                evaluations = [evaluate_cached(session, engine, board, settings)]
                for move in game.moves:
                    board.push_uci(move.uci)
                    evaluations.append(evaluate_cached(session, engine, board, settings))
                    analysis.plies_done = len(evaluations) - 1
                    session.commit()
                analysis.result = build_report(game, evaluations, engine.name, settings)
            analysis.status = "done"
        except Exception as error:
            log.exception("analysis of %s failed", game_id)
            session.rollback()
            analysis.status = "failed"
            analysis.error = str(error) or type(error).__name__
        analysis.finished_at = utcnow()
        session.commit()
