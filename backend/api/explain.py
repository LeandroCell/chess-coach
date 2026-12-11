"""Explanation endpoint: a move of an analysed game explained in words."""

from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, HTTPException, Path, Request

from api.deps import SessionDep
from api.schemas import Error, ExplainWarmup, MoveExplanation
from db.models import Game
from explain.service import CheckFailed, NotExplainable, ProviderUnavailable, explain_move

router = APIRouter(tags=["explain"])


@router.post(
    "/api/games/{gameId}/moves/{ply}/explanation",
    operation_id="explainMove",
    summary="Explain a move in words (language model, checked against the engine lines)",
    response_description="OK",
    responses={
        404: {"model": Error, "description": "Game or move not found"},
        409: {"model": Error, "description": "Analysis not finished; see /analysis/status"},
        503: {
            "model": Error,
            "description": "No language model configured, model failed, or its answer "
            "named moves outside the engine lines",
        },
    },
)
def post_explanation(
    request: Request,
    session: SessionDep,
    game_id: Annotated[str, Path(alias="gameId")],
    ply: Annotated[int, Path(ge=1, description="1-based half-move index")],
) -> MoveExplanation:
    game = session.get(Game, game_id)
    if game is None:
        raise HTTPException(404, "Game not found")
    if game.analysis is None or game.analysis.status != "done":
        raise HTTPException(409, "Analysis not finished; see /status")
    try:
        provider = request.app.state.explain_provider_factory()
        result = explain_move(session, game, ply, provider)
    except NotExplainable as error:
        raise HTTPException(404, str(error)) from error
    except (ProviderUnavailable, CheckFailed) as error:
        raise HTTPException(503, str(error)) from error
    session.commit()
    return MoveExplanation(
        game_id=game.id,
        ply=ply,
        text=result.text,
        provider=result.provider,
        model=result.model,
        cached=result.cached,
    )


@router.post(
    "/api/explain/warmup",
    operation_id="warmUpExplanations",
    summary="Load the language model in the background, e.g. when a game review opens",
    response_description="OK",
)
def post_warmup(request: Request, background: BackgroundTasks) -> ExplainWarmup:
    try:
        provider = request.app.state.explain_provider_factory()
    except ProviderUnavailable:
        return ExplainWarmup(provider=None, model=None, warming=False)
    warm_up = getattr(provider, "warm_up", None)
    if warm_up is not None:
        background.add_task(warm_up)  # after the response; errors only end up in the log
    return ExplainWarmup(provider=provider.name, model=provider.model, warming=warm_up is not None)
