"""Game phases (opening, middlegame, endgame) as Lichess divides a game.

Port of scalachess `Divider` (core/src/main/scala/Divider.scala @ 19e9ef9f, MIT licence):
the middlegame starts at the first position with at most 10 major and minor pieces, a sparse
back rank or a mixedness score above 150; the endgame starts at the first position with at
most 6 major and minor pieces. Positions are indexed by ply (0 = start position).
"""

from dataclasses import dataclass

import chess

# 2x2 regions over the board, as in Divider.mixednessRegions: region i covers files x, x+1
# and ranks y-1, y for x = i % 7 and y = i // 7 + 1.
_REGIONS = [0x0303 << (x + 8 * y) for y in range(7) for x in range(7)]


@dataclass(frozen=True)
class Division:
    middle: int | None  # ply where the middlegame starts
    end: int | None  # ply where the endgame starts

    def phase(self, ply: int) -> str:
        """Phase of the move with this ply (1-based), as lila's phaseOf."""
        if self.middle is None or ply < self.middle:
            return "opening"
        if self.end is not None and ply >= self.end:
            return "endgame"
        return "middlegame"


def _majors_and_minors(board: chess.Board) -> int:
    return chess.popcount(board.occupied & ~(board.kings | board.pawns))


def _backrank_sparse(board: chess.Board) -> bool:
    white = board.occupied_co[chess.WHITE]
    black = board.occupied_co[chess.BLACK]
    return (
        chess.popcount(chess.BB_RANK_1 & white) < 4 or chess.popcount(chess.BB_RANK_8 & black) < 4
    )


def _score(y: int, white: int, black: int) -> int:
    if white == 0:
        if black == 1:
            return 1 + y
        if black == 2:
            return 2 + (6 - y) if y < 6 else 0
        if black in (3, 4):
            return 3 + (7 - y) if y < 7 else 0
        return 0
    if white == 1:
        if black == 0:
            return 1 + (8 - y)
        if black == 1:
            return 5 + abs(4 - y)
        if black == 2:
            return 4 + (7 - y)
        if black == 3:
            return 5 + (7 - y)
        return 0
    if white == 2:
        if black == 0:
            return 2 + (y - 2) if y > 2 else 0
        if black == 1:
            return 4 + (y - 1)
        if black == 2:
            return 7
        return 0
    if white == 3:
        if black == 0:
            return 3 + (y - 1) if y > 1 else 0
        if black == 1:
            return 5 + (y - 1)
        return 0
    if white == 4 and black == 0:
        return 3 + (y - 1) if y > 1 else 0
    return 0


def _mixedness(board: chess.Board) -> int:
    white = board.occupied_co[chess.WHITE]
    black = board.occupied_co[chess.BLACK]
    total = 0
    for index, region in enumerate(_REGIONS):
        y = index // 7 + 1
        total += _score(y, chess.popcount(white & region), chess.popcount(black & region))
    return total


def divide(boards: list[chess.Board]) -> Division:
    """Division of a game from its positions, start position first."""
    middle = next(
        (
            index
            for index, board in enumerate(boards)
            if _majors_and_minors(board) <= 10 or _backrank_sparse(board) or _mixedness(board) > 150
        ),
        None,
    )
    end = None
    if middle is not None:
        end = next(
            (index for index, board in enumerate(boards) if _majors_and_minors(board) <= 6), None
        )
    if middle is not None and end is not None and middle >= end:
        middle = None
    return Division(middle=middle, end=end)


def positions(initial_fen: str, ucis: list[str]) -> list[chess.Board]:
    board = chess.Board(initial_fen)
    boards = [board.copy(stack=False)]
    for uci in ucis:
        board.push_uci(uci)
        boards.append(board.copy(stack=False))
    return boards
