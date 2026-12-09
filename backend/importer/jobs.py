"""Import jobs: create an ImportRun, then fetch and store the months in the background."""

import logging
import threading
from collections.abc import Callable

from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from db.models import ImportRun, Player, utcnow
from importer.chesscom import ArchiveMonth, ChessComClient
from importer.store import store_games

log = logging.getLogger(__name__)

# One import at a time, so progress is easy to follow and Chess.com sees serial traffic.
_JOB_LOCK = threading.Lock()


def create_import(
    session: Session, client: ChessComClient, username: str, since: str | None
) -> tuple[ImportRun, list[ArchiveMonth]]:
    """Check the player exists (raises ChessComError 404 otherwise) and queue a run."""
    months = client.archive_months(username)
    if since:
        months = [month for month in months if month >= ArchiveMonth.parse(since)]

    player = session.scalar(select(Player).where(Player.username == username))
    if player is None:
        player = Player(username=username)
    run = ImportRun(player=player, since=since, archives_total=len(months))
    session.add(run)
    session.commit()
    return run, months


def run_import(
    session_factory: sessionmaker,
    client_factory: Callable[[], ChessComClient],
    run_id: int,
    months: list[ArchiveMonth],
) -> None:
    """Load the months one after another; progress is committed after each month."""
    with _JOB_LOCK, session_factory() as session, client_factory() as client:
        run = session.get(ImportRun, run_id)
        run.status = "running"
        session.commit()
        try:
            for month in months:
                games = client.month_games(run.player.username, month)
                run.games_imported += store_games(session, games, import_run_id=run.id)
                run.archives_done += 1
                session.commit()
            run.status = "done"
        except Exception as error:
            log.exception("import %s failed", run_id)
            session.rollback()
            run.status = "failed"
            run.error = str(error)
        run.finished_at = utcnow()
        session.commit()
