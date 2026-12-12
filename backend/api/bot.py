"""Bot endpoints: a move at adjustable strength for games on our own board, and the
available engines (issues #37, #64).

With engine "auto", up to the strongest Maia net (about 1725 Chess.com Elo) Maia plays
human-like moves if Lc0 and the nets are set up (analysis/maia.py); otherwise and above,
Stockfish (analysis/bot.py). "maia" and "stockfish" pick one engine; "own" is our own Rust
engine (analysis/own_engine.py), only when asked for.
"""

import logging

import chess
from fastapi import APIRouter, HTTPException, Request

from analysis.bot import MAX_ELO, MIN_ELO, pick_move
from analysis.engine import EngineUnavailable
from analysis.maia import max_elo
from analysis.own_engine import MAX_OWN_ELO, pick_own_move
from api.schemas import BotEngineInfo, BotEngines, BotMove, BotMoveRequest, Error, MoveRef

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
            "description": "Engine not available (STOCKFISH_PATH, LC0_PATH or OWN_ENGINE_PATH "
            "missing, no Maia nets, or the engine failed)",
        }
    },
)
def bot_move(body: BotMoveRequest, request: Request) -> BotMove:
    board = chess.Board(body.fen)  # validated in BotMoveRequest
    if body.engine == "own":
        try:
            with request.app.state.own_engine.use() as engine:
                move = pick_own_move(engine, board, body.elo)
        except EngineUnavailable as error:
            raise HTTPException(503, str(error)) from error
        except Exception as error:  # crashed, timed out or answered an illegal move
            raise HTTPException(503, f"Own engine failed: {error}") from error
        return BotMove(move=MoveRef(uci=move.uci(), san=board.san(move)), engine="own")
    if body.engine == "maia":
        try:
            with request.app.state.maia.use() as maia:
                move = maia.move(board, body.elo, clamp=True)
        except EngineUnavailable as error:
            raise HTTPException(503, str(error)) from error
        except Exception as error:  # Lc0 crashed or timed out
            raise HTTPException(503, f"Maia failed: {error}") from error
        return BotMove(move=MoveRef(uci=move.uci(), san=board.san(move)), engine="maia")
    if body.engine in (None, "auto"):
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


@router.get(
    "/api/bot/engines",
    operation_id="getBotEngines",
    summary="Bot engines and whether they can play here",
    response_description="OK",
)
def bot_engines(request: Request) -> BotEngines:
    """Starts each engine once to check it (the processes are then reused for moves)."""
    stockfish = BotEngineInfo(
        engine="stockfish", available=True, min_elo=MIN_ELO, max_elo=MAX_ELO, detail=None
    )
    try:
        with request.app.state.bot_engine.use():
            pass
    except Exception as error:
        stockfish = stockfish.model_copy(update={"available": False, "detail": str(error)})

    maia = BotEngineInfo(
        engine="maia", available=False, min_elo=MIN_ELO, max_elo=MIN_ELO, detail=None
    )
    try:
        with request.app.state.maia.use() as engine:
            maia = maia.model_copy(
                update={"available": True, "max_elo": max_elo(engine.levels) or MIN_ELO}
            )
    except Exception as error:
        maia = maia.model_copy(update={"detail": str(error)})

    own = BotEngineInfo(
        engine="own", available=True, min_elo=MIN_ELO, max_elo=MAX_OWN_ELO, detail=None
    )
    try:
        with request.app.state.own_engine.use():
            pass
    except Exception as error:
        own = own.model_copy(update={"available": False, "detail": str(error)})
    return BotEngines(engines=[stockfish, maia, own])
