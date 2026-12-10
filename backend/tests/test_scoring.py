import pytest

from analysis.engine import Score
from analysis.scoring import (
    MoveScore,
    classify,
    critical_plies,
    game_accuracy,
    move_accuracy,
    win_percent,
    win_percent_loss,
    winning_chances,
)


def cp(value: int) -> Score:
    return Score(cp=value)


def mate(value: int) -> Score:
    return Score(mate=value)


# --- win percent -------------------------------------------------------------------------


def test_win_percent_matches_the_fixture():
    assert round(win_percent(cp(30), white_to_move=True), 1) == 52.8
    assert win_percent(cp(0), white_to_move=True) == 50


def test_centipawns_are_capped_at_1000():
    assert win_percent(cp(5000), True) == win_percent(cp(1000), True)
    assert winning_chances(-3000) == winning_chances(-1000)


def test_mate_counts_as_1000_centipawns():
    assert win_percent(mate(3), True) == win_percent(cp(1000), True)
    assert win_percent(mate(-2), False) == win_percent(cp(-1000), False)
    # mate = 0: the side to move is mated
    assert win_percent(mate(0), white_to_move=True) == win_percent(cp(-1000), True)
    assert win_percent(mate(0), white_to_move=False) == win_percent(cp(1000), False)


# --- classification (lila Advice.scala) --------------------------------------------------


@pytest.mark.parametrize(
    ("before", "after", "expected"),
    [
        (0, 0, "none"),
        (0, -50, "none"),  # loss in winningChances ≈ 0.09
        (0, -60, "inaccuracy"),  # ≈ 0.11
        (0, -110, "inaccuracy"),  # ≈ 0.1998, just below a mistake
        (0, -115, "mistake"),  # ≈ 0.21
        (0, -170, "blunder"),  # ≈ 0.30
        (300, 500, "none"),  # gaining is never a mistake
    ],
)
def test_white_move_thresholds(before, after, expected):
    assert classify(cp(before), cp(after), mover_is_white=True) == expected


def test_black_moves_are_judged_from_blacks_view():
    assert classify(cp(0), cp(170), mover_is_white=False) == "blunder"
    assert classify(cp(0), cp(-170), mover_is_white=False) == "none"


def test_thresholds_follow_winning_chances_exactly():
    # Find the cp drop where the loss reaches 0.1 and check both sides of it.
    drop = next(d for d in range(1, 500) if winning_chances(0) - winning_chances(-d) >= 0.1)
    assert classify(cp(0), cp(-drop), True) == "inaccuracy"
    assert classify(cp(0), cp(-(drop - 1)), True) == "none"


def test_allowing_mate_depends_on_the_eval_before():
    assert classify(cp(50), mate(-3), mover_is_white=True) == "blunder"
    assert classify(cp(-800), mate(-3), mover_is_white=True) == "mistake"
    assert classify(cp(-1200), mate(-3), mover_is_white=True) == "inaccuracy"
    assert classify(cp(-50), mate(3), mover_is_white=False) == "blunder"


def test_losing_a_forced_mate_depends_on_the_eval_after():
    assert classify(mate(2), cp(300), mover_is_white=True) == "blunder"
    assert classify(mate(2), cp(800), mover_is_white=True) == "mistake"
    assert classify(mate(2), cp(1500), mover_is_white=True) == "inaccuracy"
    assert classify(mate(2), mate(-4), mover_is_white=True) == "blunder"
    assert classify(mate(-2), cp(-1500), mover_is_white=False) == "inaccuracy"


def test_slower_mate_or_delivering_mate_is_fine():
    assert classify(mate(2), mate(5), mover_is_white=True) == "none"
    assert classify(mate(1), mate(0), mover_is_white=True) == "none"
    assert classify(mate(-1), mate(0), mover_is_white=False) == "none"


def test_win_percent_loss_is_from_the_movers_view():
    assert win_percent_loss(60, 40, mover_is_white=True) == 20
    assert win_percent_loss(60, 40, mover_is_white=False) == 0
    assert win_percent_loss(40, 60, mover_is_white=False) == 20


# --- accuracy (lila AccuracyPercentTest.scala) -------------------------------------------


def test_move_accuracy():
    assert move_accuracy(50, 50) == 100
    assert move_accuracy(50, 60) == 100
    assert move_accuracy(80, 0) < 2  # floor is 0, plus Lichess' bonus of 1
    assert 60 < move_accuracy(50, 40) < 70


def compute(cps: list[int], white_starts: bool = True) -> dict:
    initial = 15  # lila evals.legacyInitial
    percents = [win_percent(cp(value), True) for value in [initial, *cps]]
    return game_accuracy(percents, white_starts)


def close(value: float | None, expected: float, delta: float) -> bool:
    return value is not None and abs(value - expected) <= delta


def test_empty_and_single_move_games():
    assert compute([]) == {"white": None, "black": None}
    assert compute([15])["black"] is None


@pytest.mark.parametrize(
    ("cps", "white", "black", "delta_white", "delta_black"),
    [
        ([15, 15], 100, 100, 1, 1),
        ([-900, -900], 10, 100, 5, 1),
        ([15, 900], 100, 10, 1, 5),
        ([-900, 0], 10, 10, 5, 5),
        ([15] * 20, 100, 100, 1, 1),
        ([15] * 20 + [-900], 50, 100, 5, 1),
        ([15] * 21 + [900], 100, 50, 1, 5),
        ([-50, 15] * 5, 76, 76, 8, 8),
        ([-50, 15] * 50, 76, 76, 8, 8),
        ([-135, 15] * 50, 54, 54, 8, 8),
        ([-435, 15] * 50, 20, 20, 8, 8),
    ],
)
def test_game_accuracy_matches_lichess_tests(cps, white, black, delta_white, delta_black):
    result = compute(cps)
    assert close(result["white"], white, delta_white)
    assert close(result["black"], black, delta_black)


@pytest.mark.parametrize(
    ("cps", "white", "black", "delta_white", "delta_black"),
    [
        ([15, 15], 100, 100, 1, 1),
        ([900, 900], 100, 10, 1, 5),
        ([15, -900], 10, 100, 5, 1),
        ([900, 0], 10, 10, 5, 5),
    ],
)
def test_game_accuracy_when_black_starts(cps, white, black, delta_white, delta_black):
    result = compute(cps, white_starts=False)
    assert close(result["white"], white, delta_white)
    assert close(result["black"], black, delta_black)


# --- turning points (own rule) -----------------------------------------------------------


def test_takes_up_to_five_classified_moves_by_loss_in_ply_order():
    moves = [MoveScore(ply, "blunder", float(ply)) for ply in range(1, 8)]
    assert critical_plies(moves) == [3, 4, 5, 6, 7]


def test_fills_up_to_three_with_the_largest_other_losses():
    moves = [
        MoveScore(1, "none", 0.0),
        MoveScore(2, "none", 2.0),
        MoveScore(3, "mistake", 12.0),
        MoveScore(4, "none", 4.0),
        MoveScore(5, "none", 1.0),
    ]
    assert critical_plies(moves) == [2, 3, 4]


def test_flawless_game_has_fewer_turning_points():
    moves = [MoveScore(1, "none", 0.0), MoveScore(2, "none", 0.5), MoveScore(3, "none", 0.0)]
    assert critical_plies(moves) == [2]
