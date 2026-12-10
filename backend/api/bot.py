"""Bot endpoint: a move at adjustable strength for games on our own board (issue #37)."""

import chess
from fastapi import APIRouter, HTTPException, Request

from analysis.bot import pick_move
from analysis.engine import EngineUnavailable
from api.schemas import BotMove, BotMoveRequest, Error, MoveRef

router = APIRouter(tags=["bot"])


@router.post(
    "/api/bot/move",
    operation_id="botMove",
    summary="Move of the bot at the given strength",
    response_description="OK",
    responses={
        503: {
            "model": Error,
            "description": "Engine not available (STOCKFISH_PATH missing or engine failed)",
        }
    },
)
def bot_move(body: BotMoveRequest, request: Request) -> BotMove:
    board = chess.Board(body.fen)  # validated in BotMoveRequest
    try:
        with request.app.state.bot_engine.use() as engine:
            move = pick_move(engine, board, body.elo)
    except EngineUnavailable as error:
        raise HTTPException(503, str(error)) from error
    except Exception as error:  # engine crashed or timed out
        raise HTTPException(503, f"Engine failed: {error}") from error
    return BotMove(move=MoveRef(uci=move.uci(), san=board.san(move)), engine="stockfish")
