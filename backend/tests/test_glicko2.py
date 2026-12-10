import pytest

from puzzles.glicko2 import Rating, update, update_many


def test_matches_glickmans_worked_example():
    # Mark Glickman, "Example of the Glicko-2 system", section "Example calculation".
    player = Rating(rating=1500, deviation=200, volatility=0.06)

    new = update_many(player, [(1400, 30, 1), (1550, 100, 0), (1700, 300, 0)])

    assert new.rating == pytest.approx(1464.06, abs=0.01)
    assert new.deviation == pytest.approx(151.52, abs=0.01)
    assert new.volatility == pytest.approx(0.05999, abs=0.00001)


def test_solving_raises_and_failing_lowers_the_rating():
    player = Rating(rating=1500, deviation=250, volatility=0.06)

    solved = update(player, 1500, 75, 1)
    failed = update(player, 1500, 75, 0)

    assert solved.rating > 1500 > failed.rating
    assert solved.deviation < 250 and failed.deviation < 250


def test_deviation_never_drops_below_the_floor():
    player = Rating(rating=1500, deviation=30, volatility=0.06)

    assert update(player, 1500, 50, 1).deviation == 50
