"""Time-trouble evaluation per move, from the clock times in the PGN.

Own rule (no Lichess template), documented in docs/analysis-notes.md once the contract uses it:
a move counts as played in time trouble when the clock before the move was below
max(10 % of the base time, 2 x increment, 10 s); daily games have no time trouble.
"""

from dataclasses import dataclass

from importer.pgn import parse_time_control

SHARE = 0.10
MIN_SECONDS = 10.0


@dataclass(frozen=True)
class ClockMove:
    ply: int
    clock_before: float | None  # mover's clock when the move started
    time_spent: float | None
    in_time_trouble: bool


def threshold(time_control: str) -> float | None:
    """Seconds below which a player is in time trouble; None without a clock."""
    parsed = parse_time_control(time_control)
    if parsed is None:
        return None
    base, increment = parsed
    return max(SHARE * base, 2 * increment, MIN_SECONDS)


def clock_moves(
    time_control: str, clocks: list[float | None], times_spent: list[float | None]
) -> list[ClockMove]:
    """Per-move clock facts; clocks[i] is the mover's clock after ply i + 1."""
    limit = threshold(time_control)
    parsed = parse_time_control(time_control)
    result = []
    if len(clocks) != len(times_spent):
        raise ValueError("clocks and times_spent differ in length")
    for index, spent in enumerate(times_spent):
        # Before the move: the same player's clock after their previous move, or the base.
        if index >= 2:
            before = clocks[index - 2]
        else:
            before = parsed[0] if parsed else None
        trouble = limit is not None and before is not None and before < limit
        result.append(ClockMove(index + 1, before, spent, trouble))
    return result


@dataclass(frozen=True)
class TimeTroubleSummary:
    moves: int  # moves of this side played in time trouble
    errors: int  # of these, classified as inaccuracy, mistake or blunder
    errors_otherwise: int
    moves_otherwise: int


def summarize(
    moves: list[ClockMove],
    classifications: list[str | None],
    white: bool,
    white_starts: bool = True,
) -> TimeTroubleSummary:
    """Errors in and outside time trouble for one side; classifications are per ply.

    white_starts is False for games that start from a position with Black to move.
    """
    in_trouble = errors = other = other_errors = 0
    for move, classification in zip(moves, classifications, strict=True):
        if ((move.ply % 2 == 1) == white_starts) != white:
            continue
        error = classification in ("inaccuracy", "mistake", "blunder")
        if move.in_time_trouble:
            in_trouble += 1
            errors += error
        else:
            other += 1
            other_errors += error
    return TimeTroubleSummary(in_trouble, errors, other_errors, other)
