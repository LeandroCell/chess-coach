"""Explanation endpoint: a move of an analysed game explained in words."""

import json
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, HTTPException, Path, Request
from fastapi.responses import StreamingResponse

from api.deps import SessionDep
from api.schemas import Error, ExplainWarmup, MoveExplanation
from db.models import Game
from explain.service import (
    CheckFailed,
    NotExplainable,
    ProviderUnavailable,
    Result,
    explain_move,
    explain_move_stream,
    facts_for,
)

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
    return to_explanation(game.id, ply, result)


def to_explanation(game_id: str, ply: int, result: Result) -> MoveExplanation:
    return MoveExplanation(
        game_id=game_id,
        ply=ply,
        text=result.text,
        provider=result.provider,
        model=result.model,
        cached=result.cached,
    )


STREAM_DESCRIPTION = """Server-Sent Events (read with fetch, EventSource cannot POST):

- `event: sentence`, data `{"text": "..."}`: the next sentence; already checked against the
  engine lines, like the whole answer of explainMove.
- `event: reset`, data `{}`: drop the sentences shown so far; a corrected answer follows.
- `event: done`, data `MoveExplanation`: the full text, stored like explainMove.
- `event: error`, data `Error`: the model failed or kept naming wrong moves; nothing stored.

A stored explanation comes at once as sentences plus done (cached true). Errors before
the stream starts are answered like explainMove (404, 409, 503)."""


def _event(kind: str, data: dict) -> str:
    return f"event: {kind}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


@router.post(
    "/api/games/{gameId}/moves/{ply}/explanation/stream",
    operation_id="streamMoveExplanation",
    summary="Explain a move sentence by sentence as the model writes it (issue #93)",
    response_class=StreamingResponse,
    responses={
        200: {
            "description": STREAM_DESCRIPTION,
            "content": {"text/event-stream": {"schema": {"type": "string"}}},
        },
        404: {"model": Error, "description": "Game or move not found"},
        409: {"model": Error, "description": "Analysis not finished; see /analysis/status"},
        503: {"model": Error, "description": "No language model configured"},
    },
)
def post_explanation_stream(
    request: Request,
    session: SessionDep,
    game_id: Annotated[str, Path(alias="gameId")],
    ply: Annotated[int, Path(ge=1, description="1-based half-move index")],
) -> StreamingResponse:
    game = session.get(Game, game_id)
    if game is None:
        raise HTTPException(404, "Game not found")
    if game.analysis is None or game.analysis.status != "done":
        raise HTTPException(409, "Analysis not finished; see /status")
    try:
        facts_for(game, ply)
    except NotExplainable as error:
        raise HTTPException(404, str(error)) from error
    try:
        provider = request.app.state.explain_provider_factory()
    except ProviderUnavailable as error:
        raise HTTPException(503, str(error)) from error
    session_factory = request.app.state.session_factory

    def events():
        # Own session: the request's session ends before the stream does.
        with session_factory() as stream_session:
            stream_game = stream_session.get(Game, game_id)
            for kind, payload in explain_move_stream(stream_session, stream_game, ply, provider):
                if kind == "sentence":
                    yield _event("sentence", {"text": payload})
                elif kind == "reset":
                    yield _event("reset", {})
                elif kind == "done":
                    stream_session.commit()
                    explanation = to_explanation(game_id, ply, payload)
                    yield _event("done", explanation.model_dump(mode="json", by_alias=True))
                else:
                    yield _event("error", {"detail": payload})

    return StreamingResponse(events(), media_type="text/event-stream")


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
