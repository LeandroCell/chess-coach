"""Turn raw Chess.com game objects into Game rows (with parsed moves) and store them."""

import logging
import re
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from db.models import Game, GameMove
from importer.pgn import PgnError, parse_pgn
from openings.book import load_book
from openings.games import name_opening

log = logging.getLogger(__name__)

# Result codes of the loser (decisive games) or of both players (draws), from the
# "Game results codes" table of the Published-Data API docs, mapped to the contract's
# termination wording. Unknown codes are stored as they are.
TERMINATIONS = {
    "checkmated": "checkmate",
    "resigned": "resignation",
    "timeout": "timeout",
    "abandoned": "abandoned",
    "agreed": "agreement",
    "repetition": "repetition",
    "stalemate": "stalemate",
    "insufficient": "insufficient_material",
    "50move": "fifty_move_rule",
    "timevsinsufficient": "timeout_vs_insufficient_material",
}

_GAME_URL = re.compile(r"/game/(live|daily)/(\d+)")


def game_id(raw: dict[str, Any]) -> str:
    """'https://www.chess.com/game/live/123' -> 'chesscom-live-123'.

    Live and daily games are numbered separately, so the kind is part of the id.
    """
    match = _GAME_URL.search(raw["url"])
    if not match:
        raise ValueError(f"unexpected Chess.com game URL: {raw['url']}")
    return f"chesscom-{match[1]}-{match[2]}"


def is_supported(raw: dict[str, Any]) -> bool:
    """Only standard chess; variants (chess960, crazyhouse, ...) are skipped."""
    return raw.get("rules") == "chess"


def termination(raw: dict[str, Any]) -> str:
    white, black = raw["white"]["result"], raw["black"]["result"]
    code = black if white == "win" else white
    return TERMINATIONS.get(code, code)


def opening_name(eco_url: str | None) -> str | None:
    """Rough name from the ECOUrl slug: '.../openings/Petrovs-Defense' -> 'Petrovs Defense'.

    With the opening book downloaded, openings/games.py replaces it by the proper name.
    """
    if not eco_url or "/openings/" not in eco_url:
        return None
    return eco_url.rsplit("/openings/", 1)[1].replace("-", " ")


def game_from_chesscom(raw: dict[str, Any], import_run_id: int | None = None) -> Game:
    parsed = parse_pgn(raw["pgn"])
    headers = parsed.headers
    return Game(
        id=game_id(raw),
        source="chesscom",
        url=raw["url"],
        played_at=datetime.fromtimestamp(raw["end_time"], UTC).replace(tzinfo=None),
        time_control=raw["time_control"],
        time_class=raw["time_class"],
        white_username=raw["white"]["username"],
        white_rating=raw["white"].get("rating"),
        black_username=raw["black"]["username"],
        black_rating=raw["black"].get("rating"),
        result=headers.get("Result", "*"),
        termination=termination(raw),
        eco=headers.get("ECO"),
        opening_name=opening_name(headers.get("ECOUrl")),
        ply_count=len(parsed.moves),
        initial_fen=parsed.initial_fen,
        pgn=raw["pgn"],
        import_run_id=import_run_id,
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
            for m in parsed.moves
        ],
    )


def store_games(
    session: Session, raw_games: list[dict[str, Any]], import_run_id: int | None = None
) -> int:
    """Add games not stored yet; returns how many were new. The caller commits.

    Games whose PGN cannot be parsed are logged and skipped.

    A game between two tracked players shows up in both archives but is stored once.
    """
    candidates = {game_id(raw): raw for raw in raw_games if is_supported(raw)}
    existing = set(session.scalars(select(Game.id).where(Game.id.in_(candidates))))
    book = load_book() if len(existing) < len(candidates) else None
    stored = 0
    for gid, raw in candidates.items():
        if gid in existing:
            continue
        try:
            game = game_from_chesscom(raw, import_run_id)
            if book is not None:
                name_opening(game, book)
        except (PgnError, KeyError, ValueError) as error:
            # One broken game must not stop the whole import.
            log.warning("skipping game %s: %s", gid, error)
            continue
        session.add(game)
        stored += 1
    return stored
