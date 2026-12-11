"""Puzzle training: pick the next puzzle, check moves, keep the Glicko-2 rating.

Rules (docs/decisions.md): one rating per local installation on the Lichess puzzle scale,
starting from the Chess.com rating of the most recently imported account, converted; only
the first finished try of a puzzle counts.
A hint before that try finishes, or giving up, counts as a loss (issue #80, decided
2026-12-11). Every finished puzzle (solved or given up) goes into puzzle_history.
Own-game puzzles (puzzles/own.py) never change the rating; they are repeated by spaced
repetition instead (puzzles/review.py).
"""

import random
from dataclasses import dataclass

import chess
from sqlalchemy import exists, func, select
from sqlalchemy.orm import Session

from analysis.rating_scale import lichess_rating
from db.models import (
    Game,
    ImportRun,
    Player,
    Puzzle,
    PuzzleAttempt,
    PuzzleHistoryEntry,
    PuzzleRatingState,
    PuzzleReview,
    PuzzleTheme,
)
from puzzles import own, review
from puzzles.glicko2 import Rating, update

DEFAULT_RATING = 1500.0
START_DEVIATION = 250.0
START_VOLATILITY = 0.06
# Chess.com time classes, most meaningful for puzzles first.
TIME_CLASS_ORDER = ("rapid", "blitz", "bullet", "daily")
# The target rating is drawn from ±WINDOW around the player's rating; one of the SPREAD
# nearest untried puzzles is chosen.
WINDOW = 100
SPREAD = 20
# Themes with fewer puzzles than this are searched from the theme index, not by rating.
RARE_THEME = 50_000


class IllegalMove(ValueError):
    """A move in the attempt is not legal in the puzzle position."""


# --- rating -------------------------------------------------------------------------------


def start_rating(session: Session) -> float:
    """Latest Chess.com rating of the most recently imported account, converted to the
    Lichess scale of the puzzles (analysis/rating_scale.py, issue #62); else 1500."""
    player = session.scalar(
        select(Player).join(ImportRun).order_by(ImportRun.started_at.desc()).limit(1)
    )
    if player is None:
        return DEFAULT_RATING
    for time_class in TIME_CLASS_ORDER:
        game = session.scalar(
            select(Game)
            .where(
                Game.time_class == time_class,
                (Game.white_username == player.username) | (Game.black_username == player.username),
            )
            .order_by(Game.played_at.desc())
            .limit(1)
        )
        if game is not None:
            is_white = game.white_username.lower() == player.username.lower()
            rating = game.white_rating if is_white else game.black_rating
            if rating:
                return round(lichess_rating(rating), 1)
    return DEFAULT_RATING


def current_rating(session: Session) -> Rating:
    state = session.get(PuzzleRatingState, 1)
    if state is None:  # nothing rated yet: follow the Chess.com rating until the first try
        return Rating(start_rating(session), START_DEVIATION, START_VOLATILITY)
    return Rating(state.rating, state.deviation, state.volatility)


def attempts_count(session: Session) -> int:
    return session.scalar(select(func.count()).select_from(PuzzleAttempt))


# --- choosing a puzzle --------------------------------------------------------------------


def next_puzzle(
    session: Session,
    theme: str | None = None,
    source: str | None = None,
    rng: random.Random | None = None,
) -> Puzzle | None:
    """A random untried puzzle near the current rating.

    Picks a random target rating within ±100 of the player's rating and walks the rating
    index from there (a few rows, also with millions of puzzles); if nothing is found in
    that direction, it walks the other way.
    """
    rng = rng or random.Random()
    if source == own.SOURCE:
        # Own mistakes come back by spaced repetition: the longest-due one, theme ignored.
        own.extract_pending(session)
        return review.next_due(session)
    rating = current_rating(session).rating
    target = rating + rng.uniform(-WINDOW, WINDOW)
    query = select(Puzzle).where(~exists().where(PuzzleAttempt.puzzle_id == Puzzle.id))
    if theme:
        # Bounded count via the (theme, puzzle_id) key: cheap even for common themes.
        sample = select(PuzzleTheme.puzzle_id).where(PuzzleTheme.theme == theme).limit(RARE_THEME)
        size = session.scalar(select(func.count()).select_from(sample.subquery()))
        if size == 0:
            return None
        if size < RARE_THEME:
            # Rare theme: walking the rating index could pass millions of other puzzles,
            # so start from the theme's own puzzles instead.
            if source:
                # "source || ''" keeps SQLite from scanning the source index instead.
                query = query.where((Puzzle.source + "") == source)
            nearest = (
                query.join(PuzzleTheme, PuzzleTheme.puzzle_id == Puzzle.id)
                .where(PuzzleTheme.theme == theme)
                .order_by(func.abs(Puzzle.rating - target))
                .limit(SPREAD)
            )
            rows = session.scalars(nearest).all()
            return rows[rng.randrange(len(rows))] if rows else None
        query = query.where(
            exists().where(PuzzleTheme.theme == theme, PuzzleTheme.puzzle_id == Puzzle.id)
        )
    if source:
        query = query.where(Puzzle.source == source)
    upward = query.where(Puzzle.rating >= target).order_by(Puzzle.rating, Puzzle.id)
    downward = query.where(Puzzle.rating < target).order_by(Puzzle.rating.desc(), Puzzle.id.desc())
    if rng.random() < 0.5:
        upward, downward = downward, upward
    for candidates in (upward, downward):
        # One of the nearest rows at random, so equal ratings do not always give one puzzle.
        rows = session.scalars(candidates.limit(SPREAD)).all()
        if rows:
            return rows[rng.randrange(len(rows))]
    return None


def player_color(puzzle: Puzzle) -> str:
    """The side to move after the opponent's first move."""
    return "black" if chess.Board(puzzle.fen).turn == chess.WHITE else "white"


# --- checking moves -----------------------------------------------------------------------


@dataclass(frozen=True)
class AttemptResult:
    status: str  # continue, solved or failed
    opponent_reply: str | None
    solution: list[str] | None
    rating_before: float | None = None
    rating_after: float | None = None
    deviation: float | None = None


def check_moves(puzzle: Puzzle, moves: list[str]) -> tuple[str, str | None]:
    """('continue', reply), ('solved', None) or ('failed', None) for the player's moves so far.

    Like on Lichess, any move that gives checkmate counts as correct, even if the stored
    solution has a different one.
    """
    if not moves:
        raise IllegalMove("no moves given")
    all_moves = puzzle.moves.split()
    solution = all_moves[1:]
    board = chess.Board(puzzle.fen)
    board.push_uci(all_moves[0])
    for index, uci in enumerate(moves):
        try:
            move = chess.Move.from_uci(uci)
        except ValueError:
            raise IllegalMove(f"not a UCI move: {uci}") from None
        if move not in board.legal_moves:
            raise IllegalMove(f"illegal move: {uci}")
        expected = solution[2 * index]
        board.push(move)
        if board.is_checkmate():
            return "solved", None
        if uci != expected:
            return "failed", None
        reply_index = 2 * index + 1
        if reply_index >= len(solution):
            return "solved", None
        if index == len(moves) - 1:
            return "continue", solution[reply_index]
        board.push_uci(solution[reply_index])
    raise AssertionError("unreachable")


@dataclass(frozen=True)
class Effort:
    """What the client reports about the current try (all optional, see issue #80)."""

    hints_used: int | None = None
    misses: int | None = None
    seconds: int | None = None


def attempt(
    session: Session, puzzle: Puzzle, moves: list[str], effort: Effort | None = None
) -> AttemptResult:
    """Check the moves; the first finished try updates the rating (caller commits).

    A try with a hint counts as lost for the rating even if the moves solve it. A solved
    puzzle is written to the history; a failed one is not, because the player may try again
    (or give up, see give_up).
    """
    effort = effort or Effort()
    status, reply = check_moves(puzzle, moves)
    if status == "continue":
        return AttemptResult(status, reply, None)
    won = status == "solved" and not effort.hints_used
    result = finish(session, puzzle, status, won)
    if status == "solved":
        add_history(session, puzzle, solved=True, gave_up=False, effort=effort)
    return result


def give_up(session: Session, puzzle: Puzzle, effort: Effort | None = None) -> AttemptResult:
    """The player stops without solving: a loss if the puzzle was not rated yet."""
    effort = effort or Effort()
    if puzzle.source == own.SOURCE and effort.misses:
        # The failed move already counted for the repetition.
        result = AttemptResult("failed", None, puzzle.moves.split()[1:])
    else:
        result = finish(session, puzzle, "failed", won=False)
    add_history(session, puzzle, solved=False, gave_up=True, effort=effort)
    return result


def finish(session: Session, puzzle: Puzzle, status: str, won: bool) -> AttemptResult:
    """Repetition step for own puzzles; rating update at the first finished try of others."""
    solution = puzzle.moves.split()[1:]
    if puzzle.source == own.SOURCE:
        # Every finished try counts for the repetition; the rating stays as it is.
        state = session.get(PuzzleReview, puzzle.id)
        if state is None:
            state = PuzzleReview(puzzle_id=puzzle.id, box=0, reviews=0, lapses=0)
            session.add(state)
        review.schedule(state, won)
        return AttemptResult(status, None, solution)
    if session.get(PuzzleAttempt, puzzle.id) is not None:  # tried before: no rating change
        return AttemptResult(status, None, solution)

    before = current_rating(session)
    after = update(before, puzzle.rating, puzzle.rating_deviation or 75, 1 if won else 0)
    state = session.get(PuzzleRatingState, 1)
    if state is None:
        state = PuzzleRatingState(id=1)
        session.add(state)
    state.rating, state.deviation, state.volatility = (
        after.rating,
        after.deviation,
        after.volatility,
    )
    session.add(
        PuzzleAttempt(
            puzzle_id=puzzle.id,
            solved=won,
            rating_before=before.rating,
            rating_after=after.rating,
            deviation_after=after.deviation,
        )
    )
    session.flush()
    return AttemptResult(status, None, solution, before.rating, after.rating, after.deviation)


def add_history(
    session: Session, puzzle: Puzzle, solved: bool, gave_up: bool, effort: Effort
) -> PuzzleHistoryEntry:
    """Record a finished puzzle. The first entry of a puzzle carries the rating change of
    its first finished try, which may have happened at an earlier failed move."""
    first = not session.scalar(select(exists().where(PuzzleHistoryEntry.puzzle_id == puzzle.id)))
    rated = session.get(PuzzleAttempt, puzzle.id) if first else None
    entry = PuzzleHistoryEntry(
        puzzle_id=puzzle.id,
        solved=solved,
        gave_up=gave_up,
        first_try=first,
        hints_used=effort.hints_used,
        misses=effort.misses,
        seconds=effort.seconds,
        rating_after=rated.rating_after if rated else None,
    )
    session.add(entry)
    session.flush()
    return entry


def history(
    session: Session, limit: int, before: int | None = None
) -> list[tuple[PuzzleHistoryEntry, Puzzle]]:
    """Finished puzzles, newest first; `before` is an entry id (for the next page)."""
    query = select(PuzzleHistoryEntry, Puzzle).join(
        Puzzle, Puzzle.id == PuzzleHistoryEntry.puzzle_id
    )
    if before is not None:
        query = query.where(PuzzleHistoryEntry.id < before)
    query = query.order_by(PuzzleHistoryEntry.id.desc()).limit(limit)
    return [(entry, puzzle) for entry, puzzle in session.execute(query)]
