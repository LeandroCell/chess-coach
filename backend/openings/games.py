"""Name the openings of stored games with the opening book (issue #73)."""

import logging

import chess
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from db.models import Game, utcnow
from openings.book import OpeningBook, load_book

logger = logging.getLogger(__name__)
BATCH = 500


def name_opening(game: Game, book: OpeningBook) -> None:
    """Book name and line for the game; without a match the Chess.com name stays."""
    found = book.classify(game.initial_fen, [move.uci for move in game.moves])
    if found is not None and game.initial_fen == chess.STARTING_FEN:
        game.eco = found.eco
        game.opening_name = found.name
        game.opening_line = " ".join(found.line)
    game.opening_named_at = utcnow()


def name_pending(session: Session, book: OpeningBook | None = None) -> int:
    """Name all games that were not looked up yet (older imports); the caller commits."""
    book = book or load_book()
    if book is None:
        return 0
    named = 0
    while True:
        games = session.scalars(
            select(Game)
            .where(Game.opening_named_at.is_(None))
            .options(selectinload(Game.moves))
            .limit(BATCH)
        ).all()
        if not games:
            return named
        for game in games:
            name_opening(game, book)
        session.flush()
        named += len(games)


def opening_dict(
    eco: str | None,
    name: str | None,
    initial_fen: str,
    line: str | None,
    theory: str | None = None,
) -> dict:
    """Opening in contract form: family and variation split at the colon, line with SAN; the
    book line (book true) followed by its Stockfish continuation (book false), if any."""
    parts = name.split(":", 1) if name else []
    moves = []
    if line:
        board = chess.Board(initial_fen)
        for ucis, book in ((line, True), (theory or "", False)):
            for uci in ucis.split():
                move = chess.Move.from_uci(uci)
                moves.append({"uci": uci, "san": board.san(move), "book": book})
                board.push(move)
    return {
        "eco": eco,
        "name": name,
        "family": parts[0].strip() if parts else None,
        "variation": parts[1].strip() if len(parts) == 2 else None,
        "line": moves,
    }


def game_opening(game: Game) -> dict:
    """The game's opening in contract form, with the theory continuation once computed."""
    theory = game.opening_theory.moves if game.opening_theory is not None else None
    return opening_dict(game.eco, game.opening_name, game.initial_fen, game.opening_line, theory)
