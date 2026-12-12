import random
import sys
from collections import Counter
from pathlib import Path

import chess
import pytest

from analysis.engine import EngineUnavailable
from analysis.maia import (
    Maia,
    available_levels,
    chesscom_rating,
    choose,
    lichess_rating,
    max_elo,
    parse_policy,
    plan,
)

FAKE_LC0 = [sys.executable, str(Path(__file__).with_name("fake_lc0.py"))]
REAL_LINE = (
    "e2e4  (322 ) N:       0 (+ 0) (P: 50.12%) (WL:  -.-----) (D: -.---) (M:  -.-) "
    "(Q:  0.04558) (U: 0.87468) (S:  0.92027) (V:  -.----) "
)


@pytest.fixture
def levels(tmp_path):
    for rating in (1100, 1500, 1900):
        (tmp_path / f"maia-{rating}.pb.gz").write_bytes(b"net")
    (tmp_path / "notes.txt").write_text("ignored")
    return available_levels(tmp_path)


def test_rating_scales():
    assert lichess_rating(500) == 1090
    assert lichess_rating(1100) == 1490
    assert round(chesscom_rating(1100)) == 514
    assert round(chesscom_rating(lichess_rating(800))) == 800


def test_finds_the_nets_on_disk(levels):
    assert list(levels) == [1100, 1500, 1900]
    assert max_elo(levels) == round(chesscom_rating(1900))


def test_plan_picks_the_nearest_net_and_adds_blunders_below_the_weakest(levels):
    level, temperature, blunder = plan(1100, levels)  # Chess.com 1100 ~ Lichess 1490
    assert level == 1500 and 0.6 < temperature < 1 and blunder == 0
    assert plan(max_elo(levels), levels) == (1900, pytest.approx(0.6), 0.0)
    assert plan(round(chesscom_rating(1100)), levels)[1:] == (1.0, 0.0)  # weakest net, own rating
    assert plan(600, levels)[0] == 1100
    level, temperature, blunder = plan(300, levels)
    assert level == 1100 and 1 < temperature < 2 and 0 < blunder < 0.5
    assert plan(100, levels) == (1100, 2.0, 0.5)
    assert plan(2000, levels) is None  # above Maia: Stockfish
    assert plan(800, {}) is None


def test_parses_lc0_verbose_move_stats():
    policy = parse_policy([REAL_LINE, "node  (  20) N:       1 (+ 0) (P:  0.00%)", "junk"])
    assert policy == {"e2e4": pytest.approx(0.5012)}


def test_choose_is_greedy_at_zero_and_spreads_with_temperature():
    policy = {"e2e4": 0.6, "d2d4": 0.3, "a2a3": 0.1}
    assert choose(policy, 0.0, random.Random(1)) == "e2e4"
    rng = random.Random(2)
    warm = Counter(choose(policy, 1.0, rng) for _ in range(2000))
    hot = Counter(choose(policy, 2.0, rng) for _ in range(2000))
    assert warm["e2e4"] > warm["d2d4"] > warm["a2a3"] > 0
    assert hot["a2a3"] > warm["a2a3"]


def test_maia_draws_from_the_net_in_its_range(levels):
    board = chess.Board()
    with Maia(FAKE_LC0, levels) as maia:
        moves = Counter(maia.move(board, 900, random.Random(seed)).uci() for seed in range(60))
        assert maia.move(board, 2500) is None
    # Fake net: 70 % for the first legal move in UCI order, the rest share 30 %.
    assert moves.most_common(1)[0][0] == "a2a3"
    assert 25 < moves["a2a3"] < 55
    assert len(moves) > 3


def test_weak_maia_plays_varied_legal_moves(levels):
    board = chess.Board()
    with Maia(FAKE_LC0, levels) as maia:
        moves = {maia.move(board, 100, random.Random(seed)).uci() for seed in range(20)}
    assert len(moves) > 3
    assert all(chess.Move.from_uci(move) in board.legal_moves for move in moves)


def test_switching_nets_reloads_the_weights(levels):
    board = chess.Board()
    with Maia(FAKE_LC0, levels) as maia:
        weak, _ = maia.policy(board, 1100)
        strong, _ = maia.policy(board, 1900)
        again, _ = maia.policy(board, 1100)
    favourite = lambda policy: max(policy, key=policy.get)  # noqa: E731
    assert favourite(weak) == favourite(again) == "a2a3"
    assert favourite(strong) == "h2h4"  # fake net 1900: last legal move


def test_lowest_maia_often_plays_any_legal_move(levels):
    board = chess.Board()
    with Maia(FAKE_LC0, levels) as maia:
        moves = Counter(maia.move(board, 100, random.Random(seed)).uci() for seed in range(60))
    assert moves["a2a3"] < 30  # the fake net's favourite no longer dominates
    assert len(moves) > 10


def test_without_nets_maia_is_unavailable():
    with pytest.raises(EngineUnavailable):
        Maia(FAKE_LC0, {}).__enter__()


def test_chesscom_estimate_stays_in_range():
    from analysis.rating_scale import chesscom_estimate

    assert chesscom_estimate(1490) == 1100
    assert chesscom_estimate(400) == 100  # the table extended below would go negative
    assert chesscom_estimate(3200) == 3000
