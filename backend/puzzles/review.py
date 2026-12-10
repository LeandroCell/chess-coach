"""Spaced repetition for own-game puzzles: Leitner boxes with fixed intervals.

A new puzzle is due at once. Solved: it is due again after the interval of its box and moves
one box up. Failed: back to the first box, due again in one day. So a position you keep
solving comes back after 1, 3, 7, 14, 30 and then every 60 days.
"""

from datetime import datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from db.models import Puzzle, PuzzleReview, utcnow

INTERVAL_DAYS = (1, 3, 7, 14, 30, 60)


def schedule(review: PuzzleReview, solved: bool, now: datetime | None = None) -> None:
    """Record one finished try and set the next due date (caller commits)."""
    now = now or utcnow()
    if solved:
        review.due_at = now + timedelta(days=INTERVAL_DAYS[review.box])
        review.box = min(review.box + 1, len(INTERVAL_DAYS) - 1)
    else:
        review.box = 0
        review.due_at = now + timedelta(days=INTERVAL_DAYS[0])
        review.lapses += 1
    review.reviews += 1
    review.last_reviewed_at = now
    review.last_solved = solved


def next_due(session: Session, now: datetime | None = None) -> Puzzle | None:
    """The own-game puzzle that has been due the longest, if any."""
    now = now or utcnow()
    return session.scalar(
        select(Puzzle)
        .join(PuzzleReview, PuzzleReview.puzzle_id == Puzzle.id)
        .where(PuzzleReview.due_at <= now)
        .order_by(PuzzleReview.due_at, Puzzle.id)
        .limit(1)
    )


def due_count(session: Session, now: datetime | None = None) -> int:
    now = now or utcnow()
    return session.scalar(
        select(func.count()).select_from(PuzzleReview).where(PuzzleReview.due_at <= now)
    )


def reviewed_since(session: Session, since: datetime) -> int:
    return session.scalar(
        select(func.count()).select_from(PuzzleReview).where(PuzzleReview.last_reviewed_at >= since)
    )
