"""Chess.com <-> Lichess rating scale (issues #62, #64).

CHESSCOM_TO_LICHESS holds the blitz rows of https://chessgoals.com/rating-comparison/
(survey based, checked 2026-12-11). Between the rows the values are interpolated, outside
they are extended with the outermost segments. Used for the Maia bots (nets trained on
Lichess games), the puzzle start rating and the Chess.com estimate of Lichess puzzle
ratings. A rough guide, not an official conversion.
"""

# (Chess.com blitz, Lichess blitz), from ChessGoals.
CHESSCOM_TO_LICHESS = [
    (500, 1090),
    (600, 1160),
    (800, 1290),
    (900, 1360),
    (1100, 1490),
    (1150, 1525),
    (1400, 1685),
    (1450, 1720),
    (1700, 1885),
    (1750, 1915),
]


def _interpolate(points: list[tuple[float, float]], x: float) -> float:
    """Linear between neighbouring points, extended with the outermost segments."""
    if x <= points[0][0]:
        (x0, y0), (x1, y1) = points[0], points[1]
    elif x >= points[-1][0]:
        (x0, y0), (x1, y1) = points[-2], points[-1]
    else:
        (x0, y0), (x1, y1) = next(
            (a, b) for a, b in zip(points, points[1:], strict=False) if a[0] <= x <= b[0]
        )
    return y0 + (x - x0) * (y1 - y0) / (x1 - x0)


def lichess_rating(chesscom: float) -> float:
    """Lichess blitz rating for a Chess.com blitz rating."""
    return _interpolate(CHESSCOM_TO_LICHESS, chesscom)


def chesscom_rating(lichess: float) -> float:
    """Chess.com blitz rating for a Lichess blitz rating."""
    return _interpolate([(y, x) for x, y in CHESSCOM_TO_LICHESS], lichess)


def chesscom_estimate(lichess: float, low: int = 100, high: int = 3000) -> int:
    """Rounded Chess.com rating for a Lichess rating, kept within [low, high]."""
    return round(min(max(chesscom_rating(lichess), low), high))
