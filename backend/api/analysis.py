"""Analysis endpoints: queue a game analysis, poll its status, fetch the result, and
evaluate single positions quickly."""

from dataclasses import replace
from typing import Annotated

import chess
from fastapi import APIRouter, BackgroundTasks, HTTPException, Path, Request

from analysis.cache import evaluate_cached
from analysis.engine import EngineUnavailable, quick_settings
from analysis.jobs import request_analysis, run_analysis
from analysis.report import engine_lines
from analysis.scoring import win_percent
from analysis.tags import add_tags, needs_tags
from api.deps import SessionDep
from api.schemas import (
    AnalysisStatus,
    EngineLine,
    Error,
    EvaluateRequest,
    GameAnalysis,
    MoveRef,
    PositionEvaluation,
)
from db.models import Game

router = APIRouter(tags=["analysis"])

GameId = Annotated[str, Path(alias="gameId")]


def get_game_or_404(session: SessionDep, game_id: str) -> Game:
    game = session.get(Game, game_id)
    if game is None:
        raise HTTPException(404, "Game not found")
    return game


def to_status(game: Game) -> AnalysisStatus:
    analysis = game.analysis
    if analysis is None:
        return AnalysisStatus(
            game_id=game.id, status="none", plies_total=None, plies_done=None, error=None
        )
    return AnalysisStatus(
        game_id=game.id,
        status=analysis.status,
        plies_total=analysis.plies_total,
        plies_done=analysis.plies_done,
        error=analysis.error,
    )


@router.post(
    "/api/games/{gameId}/analysis",
    operation_id="requestAnalysis",
    summary="Queue analysis (idempotent; returns current status if already queued/done)",
    status_code=202,
    response_description="Accepted",
    responses={404: {"model": Error, "description": "Game not found"}},
)
def post_analysis(
    game_id: GameId, request: Request, background: BackgroundTasks, session: SessionDep
) -> AnalysisStatus:
    game = get_game_or_404(session, game_id)
    _, start = request_analysis(session, game)
    if start:
        state = request.app.state
        # Runs after the response is sent; the client polls .../analysis/status.
        background.add_task(run_analysis, state.session_factory, state.engine_factory, game.id)
    return to_status(game)


@router.get(
    "/api/games/{gameId}/analysis",
    operation_id="getAnalysis",
    summary="Get finished analysis",
    response_description="OK",
    responses={
        404: {"model": Error, "description": "Game not found"},
        409: {"model": Error, "description": "Analysis not finished; see /status"},
    },
)
def get_analysis(game_id: GameId, session: SessionDep) -> GameAnalysis:
    game = get_game_or_404(session, game_id)
    if game.analysis is None or game.analysis.status != "done":
        raise HTTPException(409, "Analysis not finished; see /status")
    result = game.analysis.result
    if needs_tags(result):
        # Stored before the latest derived fields: add them once, no engine needed.
        result = add_tags(result, game.time_control)
        game.analysis.result = result
        session.commit()
    return GameAnalysis(game_id=game.id, **result)


@router.get(
    "/api/games/{gameId}/analysis/status",
    operation_id="getAnalysisStatus",
    summary="Get analysis progress",
    response_description="OK",
    responses={404: {"model": Error, "description": "Game not found"}},
)
def get_analysis_status(game_id: GameId, session: SessionDep) -> AnalysisStatus:
    return to_status(get_game_or_404(session, game_id))


@router.post(
    "/api/evaluate",
    operation_id="evaluatePosition",
    summary="Evaluate a single position quickly (cached per FEN and engine settings)",
    response_description="OK",
    responses={
        503: {
            "model": Error,
            "description": "Engine not available (STOCKFISH_PATH missing or engine failed)",
        }
    },
)
def evaluate(body: EvaluateRequest, request: Request, session: SessionDep) -> PositionEvaluation:
    board = chess.Board(body.fen)  # validated in EvaluateRequest
    settings = replace(quick_settings(), multipv=body.multipv or 1)
    try:
        with request.app.state.quick_engine.use() as engine:
            result = evaluate_cached(session, engine, board, settings)
    except EngineUnavailable as error:
        raise HTTPException(503, str(error)) from error
    except Exception as error:  # engine crashed or timed out
        raise HTTPException(503, f"Engine failed: {error}") from error
    session.commit()
    pv = to_move_refs(board, result.lines[0].pv[:PV_PLIES] if result.lines else [])
    return PositionEvaluation(
        fen=body.fen,
        eval=result.score.as_dict(),
        win_percent=round(win_percent(result.score, board.turn == chess.WHITE), 1),
        best_move=pv[0] if pv else None,
        pv=pv,
        lines=[EngineLine(**line) for line in engine_lines(board, result)],
        depth=result.depth,
    )


PV_PLIES = 6


def to_move_refs(board: chess.Board, uci_moves: list[str]) -> list[MoveRef]:
    """UCI moves from this position as MoveRefs; stops at the first illegal move."""
    board = board.copy(stack=False)
    refs = []
    for uci in uci_moves:
        move = chess.Move.from_uci(uci)
        if move not in board.legal_moves:
            break
        refs.append(MoveRef(uci=uci, san=board.san(move)))
        board.push(move)
    return refs
