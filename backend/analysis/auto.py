"""Analyse new games automatically after an import (issue #38).

After an import the newest games of that player that have no analysis yet are analysed one
after another, in the same job queue as games opened in the web app. Only one game is marked
"queued" at a time, so nothing stays queued after a server restart, and a game the user opens
meanwhile starts right away through POST /api/games/{id}/analysis.

CHESS_COACH_AUTO_ANALYZE sets how many games per import (default 20, 0 turns it off).
Without a configured engine (STOCKFISH_PATH) nothing is queued.
"""

import logging
import os

from sqlalchemy import or_, select
from sqlalchemy.orm import Session, sessionmaker

from analysis.jobs import EngineFactory, request_analysis, run_analysis
from db.models import Game, GameAnalysis, ImportRun

log = logging.getLogger(__name__)

DEFAULT_LIMIT = 20


def auto_analyze_limit() -> int:
    value = os.environ.get("CHESS_COACH_AUTO_ANALYZE", "").strip()
    return int(value) if value else DEFAULT_LIMIT


def games_to_analyze(session: Session, username: str, limit: int) -> list[str]:
    """Newest games of the player without any analysis (failed ones are not retried)."""
    query = (
        select(Game.id)
        .outerjoin(GameAnalysis, GameAnalysis.game_id == Game.id)
        .where(GameAnalysis.game_id.is_(None))
        .where(or_(Game.white_username == username, Game.black_username == username))
        .order_by(Game.played_at.desc())
        .limit(limit)
    )
    return list(session.scalars(query))


def analyze_after_import(
    session_factory: sessionmaker,
    engine_factory: EngineFactory,
    run_id: int,
    limit: int | None = None,
) -> int:
    """Analyse up to `limit` games of the import's player; returns how many were started."""
    limit = auto_analyze_limit() if limit is None else limit
    if limit <= 0:
        return 0
    with session_factory() as session:
        run = session.get(ImportRun, run_id)
        if run is None:
            return 0
        game_ids = games_to_analyze(session, run.player.username, limit)
    if not game_ids:
        return 0

    try:
        with engine_factory():
            pass  # engine starts: worth queueing games
    except Exception as error:
        log.info("no automatic analysis after import %s: %s", run_id, error)
        return 0

    started = 0
    for game_id in game_ids:
        with session_factory() as session:
            game = session.get(Game, game_id)
            # Opened in the web app in the meantime, or deleted: nothing to do.
            if game is None or game.analysis is not None:
                continue
            request_analysis(session, game)
        run_analysis(session_factory, engine_factory, game_id)
        started += 1
    log.info("import %s: analysed %s games automatically", run_id, started)
    return started
