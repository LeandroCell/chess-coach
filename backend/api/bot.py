"""Bot endpoint: a move at adjustable strength for games on our own board (issues #37, #64).

Up to the strongest Maia net (about 1725 Chess.com Elo) Maia plays human-like moves if
Lc0 and the nets are set up (analysis/maia.py); otherwise and above, Stockfish (analysis/bot.py).
"""

import logging

import chess
from fastapi import APIRouter, HTTPException, Request

from analysis.bot import pick_move
from analysis.engine import EngineUnavailable
from api.schemas import BotMove, BotMoveRequest, Error, MoveRef

router = APIRouter(tags=["bot"])
logger = logging.getLogger(__name__)


def maia_move(request: Request, board: chess.Board, elo: int) -> chess.Move | None:
    """Maia's move if Lc0 and the nets are set up and the Elo is in Maia's range.

    Without Maia (or if it fails) the bot falls back to Stockfish, as before.
    """
    try:
        with request.app.state.maia.use() as maia:
            return maia.move(board, elo)
    except EngineUnavailable:
        return None
    except Exception:
        logger.exception("Maia failed; falling back to Stockfish")
        return None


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
    move = maia_move(request, board, body.elo)
    if move is not None:
        return BotMove(move=MoveRef(uci=move.uci(), san=board.san(move)), engine="maia")
    try:
        with request.app.state.bot_engine.use() as engine:
            move = pick_move(engine, board, body.elo)
    except EngineUnavailable as error:
        raise HTTPException(503, str(error)) from error
    except Exception as error:  # engine crashed or timed out
        raise HTTPException(503, f"Engine failed: {error}") from error
    return BotMove(move=MoveRef(uci=move.uci(), san=board.san(move)), engine="stockfish")
