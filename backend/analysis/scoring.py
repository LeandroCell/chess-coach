"""Win percent, move classification, accuracy and turning points.

Pure functions, no engine and no database. Formulas and thresholds follow Lichess; sources
and the exact rules are in docs/analysis-notes.md.
"""

import math
from dataclasses import dataclass
from statistics import pstdev

from analysis.engine import Score

CP_CEILING = 1000  # scalachess Eval.Cp.CEILING
WIN_MULTIPLIER = -0.00368208  # scalachess WinPercent.winningChances

# (minimum loss in winningChances, -1..+1) -> classification; see lila Advice.scala
CP_THRESHOLDS = [(0.3, "blunder"), (0.2, "mistake"), (0.1, "inaccuracy")]


def white_cp(score: Score, white_to_move: bool) -> int:
    """Centipawns from White's view, capped at ±1000. Mate counts as ±1000.

    mate = 0 means the side to move is mated, so its sign depends on whose turn it is.
    """
    if score.cp is not None:
        return max(-CP_CEILING, min(CP_CEILING, score.cp))
    if score.mate > 0:
        return CP_CEILING
    if score.mate < 0:
        return -CP_CEILING
    return -CP_CEILING if white_to_move else CP_CEILING


def winning_chances(cp: int) -> float:
    """-1 .. +1 for White."""
    cp = max(-CP_CEILING, min(CP_CEILING, cp))
    return max(-1.0, min(1.0, 2 / (1 + math.exp(WIN_MULTIPLIER * cp)) - 1))


def win_percent(score: Score, white_to_move: bool) -> float:
    """White's win probability, 0 .. 100."""
    return 50 + 50 * winning_chances(white_cp(score, white_to_move))


def _mover_view(score: Score, mover_is_white: bool) -> tuple[str, int]:
    """('cp', centipawns) or ('mate', moves) from the mover's point of view.

    A mate of 0 can only appear after the move (the opponent is mated); it stays 0 and so
    never counts as a created or lost mate.
    """
    sign = 1 if mover_is_white else -1
    if score.cp is not None:
        return "cp", sign * score.cp
    if score.mate == 0:
        return "mate", 0
    return "mate", sign * score.mate


def classify(before: Score, after: Score, mover_is_white: bool) -> str:
    """Classification of one move: none, inaccuracy, mistake or blunder.

    `before` is the score of the position before the move (mover to move), `after` the score
    after it (opponent to move). Both from White's point of view, as the engine reports them.
    """
    prev_kind, prev = _mover_view(before, mover_is_white)
    next_kind, nxt = _mover_view(after, mover_is_white)

    if prev_kind == "cp" and next_kind == "cp":
        loss = winning_chances(prev) - winning_chances(nxt)
        return next((name for limit, name in CP_THRESHOLDS if loss >= limit), "none")

    mate_created = prev_kind == "cp" and next_kind == "mate" and nxt < 0
    mate_lost = prev_kind == "mate" and prev > 0 and (next_kind == "cp" or nxt < 0)
    if mate_created:
        if prev < -999:
            return "inaccuracy"
        return "mistake" if prev < -700 else "blunder"
    if mate_lost:
        after_cp = nxt if next_kind == "cp" else 0
        if after_cp > 999:
            return "inaccuracy"
        return "mistake" if after_cp > 700 else "blunder"
    return "none"


def win_percent_loss(before_white: float, after_white: float, mover_is_white: bool) -> float:
    """Loss of win percent for the mover, in percentage points, at least 0."""
    loss = before_white - after_white if mover_is_white else after_white - before_white
    return max(0.0, loss)


def move_accuracy(before: float, after: float) -> float:
    """Accuracy of one move from win percents in the mover's view (lila AccuracyPercent)."""
    if after >= before:
        return 100.0
    win_diff = before - after
    raw = 103.1668100711649 * math.exp(-0.04354415386753951 * win_diff) - 3.166924740191411
    return max(0.0, min(100.0, raw + 1))


def _sliding(values: list[float], size: int) -> list[list[float]]:
    # Like Scala's sliding: a list shorter than the window still gives one window.
    if len(values) <= size:
        return [values]
    return [values[i : i + size] for i in range(len(values) - size + 1)]


def game_accuracy(white_win_percents: list[float], white_starts: bool = True) -> dict:
    """Accuracy per color from White's win percent of every position, start position first.

    Returns {"white": float | None, "black": float | None}; None when a color has no move.
    """
    n = len(white_win_percents)
    if n < 2:
        return {"white": None, "black": None}
    size = max(2, min(8, (n - 1) // 10))
    windows = [white_win_percents[:size]] * (min(size, n) - 2)
    windows += _sliding(white_win_percents, size)
    weights = [max(0.5, min(12.0, pstdev(window))) for window in windows]

    per_color: dict[str, list[tuple[float, float]]] = {"white": [], "black": []}
    for i, ((prev, nxt), weight) in enumerate(
        zip(_sliding(white_win_percents, 2), weights, strict=True)
    ):
        is_white = (i % 2 == 0) == white_starts
        accuracy = move_accuracy(prev, nxt) if is_white else move_accuracy(nxt, prev)
        per_color["white" if is_white else "black"].append((accuracy, weight))

    def combine(items: list[tuple[float, float]]) -> float | None:
        total_weight = sum(weight for _, weight in items)
        if not items or total_weight == 0:
            return None
        weighted = sum(value * weight for value, weight in items) / total_weight
        harmonic = len(items) / sum(1 / max(1.0, value) for value, _ in items)
        return (weighted + harmonic) / 2

    return {color: combine(items) for color, items in per_color.items()}


@dataclass(frozen=True)
class MoveScore:
    """What the turning-point selection needs to know about one move."""

    ply: int
    classification: str
    loss: float  # win percent loss for the mover


def critical_plies(moves: list[MoveScore]) -> list[int]:
    """Turning points: up to 5 classified moves with the largest loss, filled up to 3 with the
    next largest losses above 0. Returned in ply order (own rule, see analysis-notes.md)."""
    by_loss = sorted(moves, key=lambda move: (-move.loss, move.ply))
    chosen = [move for move in by_loss if move.classification != "none"][:5]
    if len(chosen) < 3:
        rest = [move for move in by_loss if move not in chosen and move.loss > 0]
        chosen += rest[: 3 - len(chosen)]
    return sorted(move.ply for move in chosen)
