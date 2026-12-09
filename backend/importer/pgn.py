"""Parse a PGN into moves with clocks, using python-chess.

Chess.com writes the remaining clock after every move as a comment: {[%clk 0:04:59.1]}.
From that we derive how long each move took.
"""

import io
from dataclasses import dataclass

import chess
import chess.pgn


class PgnError(ValueError):
    pass


@dataclass(frozen=True)
class ParsedMove:
    ply: int  # 1-based half-move index
    move_number: int
    color: str  # "white" | "black"
    san: str
    uci: str
    fen_after: str
    clock_seconds: float | None
    time_spent_seconds: float | None


@dataclass(frozen=True)
class ParsedGame:
    headers: dict[str, str]
    initial_fen: str
    moves: list[ParsedMove]


def parse_time_control(time_control: str) -> tuple[float, float] | None:
    """'300' -> (300, 0), '180+2' -> (180, 2). Daily games ('1/86400') and '-' -> None."""
    base, _, increment = time_control.partition("+")
    try:
        return float(base), float(increment or 0)
    except ValueError:
        return None


def parse_pgn(pgn: str) -> ParsedGame:
    game = chess.pgn.read_game(io.StringIO(pgn))
    if game is None:
        raise PgnError("no game found in PGN")
    if game.errors:
        raise PgnError(f"invalid PGN: {game.errors[0]}")

    board = game.board()
    initial_fen = board.fen()
    control = parse_time_control(game.headers.get("TimeControl", "-"))
    # Clock before each side's next move; at the start both have the base time.
    last_clock: dict[bool, float | None] = {
        chess.WHITE: control[0] if control else None,
        chess.BLACK: control[0] if control else None,
    }

    moves = []
    for ply, node in enumerate(game.mainline(), start=1):
        color = board.turn
        move_number = board.fullmove_number
        san = board.san(node.move)
        board.push(node.move)
        clock = node.clock()
        moves.append(
            ParsedMove(
                ply=ply,
                move_number=move_number,
                color="white" if color == chess.WHITE else "black",
                san=san,
                uci=node.move.uci(),
                fen_after=board.fen(),
                clock_seconds=clock,
                time_spent_seconds=_time_spent(last_clock[color], clock, control),
            )
        )
        last_clock[color] = clock

    return ParsedGame(headers=dict(game.headers), initial_fen=initial_fen, moves=moves)


def _time_spent(
    before: float | None, after: float | None, control: tuple[float, float] | None
) -> float | None:
    if before is None or after is None or control is None:
        return None
    # The increment is added after the move, so it must not count as negative thinking time.
    spent = before - after + control[1]
    # Clocks have tenths of a second; rounding removes float noise like 0.9000000000000341.
    return max(round(spent, 3), 0.0)
