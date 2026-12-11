"""Puzzle endpoints: next puzzle, check an attempt, give up, history, current rating."""

from datetime import UTC
from typing import Annotated

from fastapi import APIRouter, HTTPException, Path, Query
from pydantic import WithJsonSchema

from analysis.rating_scale import chesscom_estimate
from api.deps import SessionDep
from api.schemas import (
    Error,
    Puzzle,
    PuzzleAttemptRequest,
    PuzzleAttemptResult,
    PuzzleEffort,
    PuzzleGiveUpRequest,
    PuzzleHistory,
    PuzzleHistoryEntry,
    PuzzleRating,
    PuzzleSource,
    RatingUpdate,
)
from db.models import Puzzle as PuzzleRow
from puzzles.service import (
    Effort,
    IllegalMove,
    attempt,
    attempts_count,
    current_rating,
    give_up,
    history,
    next_puzzle,
    player_color,
)

router = APIRouter(prefix="/api/puzzles", tags=["puzzles"])


def to_puzzle(row: PuzzleRow) -> Puzzle:
    return Puzzle(
        id=row.id,
        source=row.source,
        fen=row.fen,
        opponent_move=row.moves.split()[0],
        player_color=player_color(row),
        rating=row.rating,
        chesscom_estimate=chesscom_estimate(row.rating),
        themes=row.themes.split(),
        game_url=row.game_url,
    )


@router.get(
    "/next",
    operation_id="getNextPuzzle",
    summary="Next puzzle near the current puzzle rating",
    response_description="OK",
    responses={404: {"model": Error, "description": "No matching puzzle"}},
)
def get_next_puzzle(
    session: SessionDep,
    # Optional, but documented as plain values like in the contract (not "or null").
    theme: Annotated[str | None, WithJsonSchema({"type": "string"})] = None,
    source: Annotated[
        PuzzleSource | None,
        WithJsonSchema({"type": "string", "enum": ["lichess", "own-game"]}),
    ] = None,
) -> Puzzle:
    row = next_puzzle(session, theme=theme, source=source)
    session.commit()  # own-game puzzles created from new analyses
    if row is None:
        raise HTTPException(
            404, "No matching puzzle (import puzzles with python -m puzzles.lichess)"
        )
    return to_puzzle(row)


@router.post(
    "/{puzzleId}/attempt",
    operation_id="attemptPuzzle",
    summary="Check the player's moves so far; finishing (solved/failed) updates the rating once",
    response_description="OK",
    responses={
        404: {"model": Error, "description": "Not found"},
        422: {"model": Error, "description": "Illegal move"},
    },
)
def post_attempt(
    body: PuzzleAttemptRequest,
    session: SessionDep,
    puzzle_id: Annotated[str, Path(alias="puzzleId")],
) -> PuzzleAttemptResult:
    row = session.get(PuzzleRow, puzzle_id)
    if row is None:
        raise HTTPException(404, "Puzzle not found")
    try:
        result = attempt(session, row, body.moves, effort(body))
    except IllegalMove as error:
        raise HTTPException(422, str(error)) from error
    session.commit()
    return to_result(result)


def effort(body: PuzzleEffort) -> Effort:
    return Effort(hints_used=body.hints_used, misses=body.misses, seconds=body.seconds)


def to_result(result) -> PuzzleAttemptResult:
    update = None
    if result.rating_after is not None:
        update = RatingUpdate(
            before=round(result.rating_before, 1),
            after=round(result.rating_after, 1),
            deviation=round(result.deviation, 1),
        )
    return PuzzleAttemptResult(
        status=result.status,
        opponent_reply=result.opponent_reply,
        solution=result.solution,
        rating_update=update,
    )


@router.post(
    "/{puzzleId}/give-up",
    operation_id="giveUpPuzzle",
    summary="Stop without solving; counts as lost if the puzzle was not rated yet",
    response_description="OK (status failed, with the solution)",
    responses={404: {"model": Error, "description": "Not found"}},
)
def post_give_up(
    body: PuzzleGiveUpRequest,
    session: SessionDep,
    puzzle_id: Annotated[str, Path(alias="puzzleId")],
) -> PuzzleAttemptResult:
    row = session.get(PuzzleRow, puzzle_id)
    if row is None:
        raise HTTPException(404, "Puzzle not found")
    result = give_up(session, row, effort(body))
    session.commit()
    return to_result(result)


@router.get(
    "/history",
    operation_id="getPuzzleHistory",
    summary="Finished puzzles, newest first",
    response_description="OK",
)
def get_puzzle_history(
    session: SessionDep,
    limit: Annotated[int, Query(ge=1, le=5000)] = 500,
    before: Annotated[int | None, Query(), WithJsonSchema({"type": "integer"})] = None,
) -> PuzzleHistory:
    rows = history(session, limit + 1, before)
    page = rows[:limit]
    return PuzzleHistory(
        entries=[
            PuzzleHistoryEntry(
                id=entry.id,
                puzzle_id=puzzle.id,
                finished_at=entry.finished_at.replace(tzinfo=UTC),
                source=puzzle.source,
                puzzle_rating=puzzle.rating,
                themes=puzzle.themes.split(),
                solved=entry.solved,
                gave_up=entry.gave_up,
                first_try=entry.first_try,
                hints_used=entry.hints_used,
                misses=entry.misses,
                seconds=entry.seconds,
                rating_after=None if entry.rating_after is None else round(entry.rating_after, 1),
            )
            for entry, puzzle in page
        ],
        next_before=page[-1][0].id if len(rows) > limit else None,
    )


@router.get(
    "/rating",
    operation_id="getPuzzleRating",
    summary="Get current puzzle rating",
    response_description="OK",
)
def get_puzzle_rating(session: SessionDep) -> PuzzleRating:
    rating = current_rating(session)
    return PuzzleRating(
        rating=round(rating.rating, 1),
        chesscom_estimate=chesscom_estimate(rating.rating),
        deviation=round(rating.deviation, 1),
        volatility=round(rating.volatility, 6),
        attempts=attempts_count(session),
    )
