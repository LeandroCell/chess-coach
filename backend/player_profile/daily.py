"""Daily plan: today's training tasks, derived from the profile (issue: roadmap phase 5).

Three kinds of tasks, each with a target and how many are done today:
- review: own-game puzzles that are due (spaced repetition), at most REVIEW_TARGET a day;
- motif: Lichess puzzles on the motif missed most often in our own games (from the profile);
- puzzles: further rated Lichess puzzles.

The web app fetches the puzzles of a task with GET /api/puzzles/next and the task's
source and theme. "Today" is the local calendar day of the machine running the backend.
"""

from datetime import UTC, date, datetime, time

from sqlalchemy import exists, func, select
from sqlalchemy.orm import Session

from db.models import Puzzle, PuzzleAttempt, PuzzleTheme
from player_profile.service import UnknownPlayer, build_profile
from puzzles import own, review

REVIEW_TARGET = 10
MOTIF_TARGET = 5
PUZZLES_TARGET = 5


def local_day(now: datetime | None = None) -> tuple[date, datetime]:
    """Today's local date and its start as naive UTC (how times are stored)."""
    local_now = (now or datetime.now(UTC)).astimezone()
    start = datetime.combine(local_now.date(), time(), tzinfo=local_now.tzinfo)
    return local_now.date(), start.astimezone(UTC).replace(tzinfo=None)


def weakest_motif(session: Session) -> str | None:
    try:
        motifs = build_profile(session, None, None)["motifs"]
    except UnknownPlayer:
        return None
    return motifs[0]["motif"] if motifs else None


def _lichess_attempts_since(session: Session, since: datetime, theme: str | None) -> int:
    query = (
        select(func.count())
        .select_from(PuzzleAttempt)
        .join(Puzzle, Puzzle.id == PuzzleAttempt.puzzle_id)
        # `source + ""` keeps SQLite off the (source, rating) index: with millions of Lichess
        # puzzles it would walk all of them instead of today's few attempts (24 s vs. 1 ms).
        .where(PuzzleAttempt.finished_at >= since, (Puzzle.source + "") == "lichess")
    )
    has_theme = exists().where(
        PuzzleTheme.puzzle_id == PuzzleAttempt.puzzle_id, PuzzleTheme.theme == theme
    )
    if theme:
        query = query.where(has_theme)
    return session.scalar(query)


def build_daily(session: Session, now: datetime | None = None) -> dict:
    """DailyPlan in contract form; the caller commits (new own-game puzzles)."""
    own.extract_pending(session)
    today, start = local_day(now)
    utc_now = (now or datetime.now(UTC)).astimezone(UTC).replace(tzinfo=None)
    due = review.due_count(session, utc_now)
    tasks = []

    reviewed = review.reviewed_since(session, start)
    review_target = min(REVIEW_TARGET, reviewed + due)
    if review_target > 0:
        tasks.append(_task("review", review_target, reviewed, own.SOURCE, None))

    motif = weakest_motif(session)
    themed = 0
    if motif:
        themed = _lichess_attempts_since(session, start, motif)
        tasks.append(_task("motif", MOTIF_TARGET, themed, "lichess", motif))
    other = _lichess_attempts_since(session, start, None) - themed
    tasks.append(_task("puzzles", PUZZLES_TARGET, other, "lichess", None))

    return {"date": today, "reviewsDue": due, "tasks": tasks}


def _task(kind: str, target: int, done: int, source: str, theme: str | None) -> dict:
    return {
        "kind": kind,
        "target": target,
        "done": min(done, target),
        "source": source,
        "theme": theme,
    }
