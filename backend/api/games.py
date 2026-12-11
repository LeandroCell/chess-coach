from datetime import UTC
from typing import Annotated

from fastapi import APIRouter, HTTPException, Path, Query
from pydantic import WithJsonSchema
from sqlalchemy import func, or_, select
from sqlalchemy.orm import selectinload

from api.deps import SessionDep
from api.schemas import Error, GameDetail, GameList, GameMove, GameSummary, Opening, Player
from db.models import Game
from openings.games import opening_dict

router = APIRouter(prefix="/api/games", tags=["games"])


def summary_fields(game: Game) -> dict:
    return dict(
        id=game.id,
        source=game.source,
        url=game.url,
        played_at=game.played_at.replace(tzinfo=UTC),
        time_control=game.time_control,
        time_class=game.time_class,
        white=Player(username=game.white_username, rating=game.white_rating),
        black=Player(username=game.black_username, rating=game.black_rating),
        result=game.result,
        termination=game.termination,
        opening=to_opening(game),
        ply_count=game.ply_count,
        analysis_status=game.analysis.status if game.analysis else "none",
    )


def to_opening(game: Game) -> Opening:
    return Opening(**opening_dict(game.eco, game.opening_name, game.initial_fen, game.opening_line))


@router.get(
    "",
    operation_id="listGames",
    summary="List imported games, newest first",
    response_description="OK",
)
def list_games(
    session: SessionDep,
    # Optional, but documented as a plain string like in the contract (not "string or null").
    username: Annotated[str | None, WithJsonSchema({"type": "string"})] = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> GameList:
    query = select(Game)
    if username:
        # Username columns use NOCASE, so this matches regardless of case.
        query = query.where(or_(Game.white_username == username, Game.black_username == username))
    total = session.scalar(select(func.count()).select_from(query.subquery()))
    games = session.scalars(
        query.options(selectinload(Game.analysis))
        .order_by(Game.played_at.desc(), Game.id)
        .limit(limit)
        .offset(offset)
    )
    items = [GameSummary(**summary_fields(game)) for game in games]
    return GameList(items=items, total=total, limit=limit, offset=offset)


@router.get(
    "/{gameId}",
    operation_id="getGame",
    summary="Get game with moves",
    response_description="OK",
    responses={404: {"model": Error, "description": "Not found"}},
)
def get_game(session: SessionDep, game_id: Annotated[str, Path(alias="gameId")]) -> GameDetail:
    game = session.get(Game, game_id, options=[selectinload(Game.moves)])
    if game is None:
        raise HTTPException(404, "Game not found")
    return GameDetail(
        **summary_fields(game),
        initial_fen=game.initial_fen,
        pgn=game.pgn,
        moves=[
            GameMove(
                ply=m.ply,
                move_number=m.move_number,
                color=m.color,
                san=m.san,
                uci=m.uci,
                fen_after=m.fen_after,
                clock_seconds=m.clock_seconds,
                time_spent_seconds=m.time_spent_seconds,
            )
            for m in game.moves
        ],
    )
