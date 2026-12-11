"""Move quality in the style of Chess.com's Game Review (issue #60).

brilliant, great, best, excellent, good, book, inaccuracy, mistake, miss, blunder.
Ported from the web's first version (web/src/analysis/moveQuality.ts) so both agree.

Thresholds follow Chess.com's help article "How are moves classified?" (loss in expected
points 0..1): best 0, excellent <= 0.02, good <= 0.05, inaccuracy <= 0.10,
mistake <= 0.20, blunder above. winPercent / 100 serves as expected points (Chess.com
also adjusts for rating; we do not). Brilliant, great and miss are our own rules:
- brilliant: (almost) the best move, a piece sacrifice along its engine line, the mover
  was not already completely winning and still stands fine afterwards;
- great: the best move when the second-best line is much worse (the only good move);
- miss: a clear error right after the opponent gave something away.
book: the position after the move is on a named line of the opening book (openings/) and the
move costs less than `GOOD`.

This is an extra field (`quality`); `classification` keeps the Lichess thresholds that
accuracy, profile and puzzles are built on.
"""

import math
from collections.abc import Callable

import chess

QUALITIES = (
    "brilliant",
    "great",
    "best",
    "excellent",
    "good",
    "book",
    "inaccuracy",
    "mistake",
    "miss",
    "blunder",
)

EXCELLENT = 2.0
GOOD = 5.0
INACCURACY = 10.0
MISTAKE = 20.0
BEST_NOISE = 0.5  # a move this close to the best counts as best
ONLY_MOVE_GAP = 15.0  # great: the second-best line is at least this much worse
PUNISHABLE = 10.0  # miss: the opponent's previous move gave away at least this much
MISS_STILL_OK = 35.0  # miss only if the mover is not lost anyway afterwards
ALREADY_WINNING = 90.0  # brilliant: not already completely winning before
STILL_FINE = 45.0  # brilliant / great: still fine after the move

PIECE_VALUES = {chess.PAWN: 1, chess.KNIGHT: 3, chess.BISHOP: 3, chess.ROOK: 5, chess.QUEEN: 9}


def win_percent_of(value: dict) -> float:
    """White's win percent of a contract Eval (cp clamped to ±1000, mate = ±1000)."""
    mate = value.get("mate")
    if mate is not None:
        cp = 1000 if mate > 0 else -1000 if mate < 0 else 0
    else:
        cp = max(-1000, min(1000, value.get("cp") or 0))
    return 50 + 50 * (2 / (1 + math.exp(-0.00368208 * cp)) - 1)


def _for_mover(white_win: float, color: str) -> float:
    return white_win if color == "white" else 100 - white_win


def _material(board: chess.Board, color: chess.Color) -> int:
    total = 0
    for piece_type, value in PIECE_VALUES.items():
        total += value * len(board.pieces(piece_type, color))
        total -= value * len(board.pieces(piece_type, not color))
    return total


def is_sacrifice(fen_before: str, pv: list[str], color: str) -> bool:
    """Along the line of the played move: after the reply and our next move we are still at
    least two pawns down compared with before the move."""
    if len(pv) < 3:
        return False
    board = chess.Board(fen_before)
    side = chess.WHITE if color == "white" else chess.BLACK
    start = _material(board, side)
    after = []
    for uci in pv[:4]:
        move = chess.Move.from_uci(uci)
        if move not in board.legal_moves:
            return False
        board.push(move)
        after.append(_material(board, side))

    def down(index: int) -> bool:
        return index >= len(after) or after[index] <= start - 2

    return after[1] <= start - 2 and down(2) and down(3)


def classify_moves(report: dict, in_book: Callable[[chess.Board], bool] | None = None) -> list[str]:
    """Quality of every move of a report (contract form), in order."""
    board = chess.Board(report["initialFen"])
    book = in_book is not None
    qualities = []
    previous = None
    for move in report["moves"]:
        fen_before = board.fen()
        board.push_uci(move["uci"])
        book = book and in_book(board)
        qualities.append(_quality(move, previous, fen_before, book))
        previous = move
    return qualities


def _quality(move: dict, previous: dict | None, fen_before: str, book: bool) -> str:
    loss = move["winPercentLoss"]
    if book and loss < GOOD:
        return "book"
    after = _for_mover(move["winPercent"], move["color"])
    opponent_erred = previous is not None and previous["winPercentLoss"] >= PUNISHABLE
    if loss >= INACCURACY and opponent_erred and after >= MISS_STILL_OK:
        return "miss"
    if loss >= MISTAKE:
        return "blunder"
    if loss >= INACCURACY:
        return "mistake"
    if loss >= GOOD:
        return "inaccuracy"
    if loss > EXCELLENT:
        return "good"

    before = after + loss
    own = next((line for line in move["lines"] if line["pv"][:1] == [move["uci"]]), None)
    if (
        own is not None
        and before < ALREADY_WINNING
        and after >= STILL_FINE
        and is_sacrifice(fen_before, own["pv"], move["color"])
    ):
        return "brilliant"
    best = move.get("bestMove")
    is_best = (best is not None and move["uci"] == best["uci"]) or loss <= BEST_NOISE
    second = next((line for line in move["lines"] if line["rank"] == 2), None)
    if (
        is_best
        and second is not None
        and before - _for_mover(win_percent_of(second["eval"]), move["color"]) >= ONLY_MOVE_GAP
        and after >= STILL_FINE
    ):
        return "great"
    return "best" if is_best else "excellent"


def counts(moves: list[dict]) -> dict:
    """{white: {quality: n}, black: {...}} over all qualities."""
    result = {color: dict.fromkeys(QUALITIES, 0) for color in ("white", "black")}
    for move in moves:
        result[move["color"]][move["quality"]] += 1
    return result
