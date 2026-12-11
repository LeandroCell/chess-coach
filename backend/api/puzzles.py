"""Puzzle endpoints: next puzzle, check an attempt, current rating."""

from typing import Annotated

from fastapi import APIRouter, HTTPException, Path
from pydantic import WithJsonSchema

from analysis.rating_scale import chesscom_estimate
from api.deps import SessionDep
from api.schemas import (
    Error,
    Puzzle,
    PuzzleAttemptRequest,
    PuzzleAttemptResult,
    PuzzleRating,
    PuzzleSource,
    RatingUpdate,
)
from db.models import Puzzle as PuzzleRow
from puzzles.service import (
    IllegalMove,
    attempt,
    attempts_count,
    current_rating,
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
        result = attempt(session, row, body.moves)
    except IllegalMove as error:
        raise HTTPException(422, str(error)) from error
    session.commit()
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
