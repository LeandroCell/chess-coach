import random

from db.models import Puzzle, PuzzleAttempt
from puzzles.service import next_puzzle

FEN = "r6k/pp2r2p/4Rp1Q/3p4/8/1N1P2R1/PqP2bPP/7K b - - 0 24"


def add_puzzles(session, ratings, themes="short"):
    for index, rating in enumerate(ratings):
        session.add(
            Puzzle(
                id=f"lichess-{rating}-{index}",
                source="lichess",
                fen=FEN,
                moves="f2g3 e6e7",
                rating=rating,
                themes=themes,
            )
        )
    session.commit()


def test_picks_puzzles_near_the_rating(session):
    add_puzzles(session, range(400, 3000, 10))  # start rating without import: 1500
    rng = random.Random(7)

    picks = [next_puzzle(session, rng=rng).rating for _ in range(50)]

    assert all(abs(rating - 1500) <= 300 for rating in picks)
    assert len(set(picks)) > 10  # not always the same puzzle


def test_falls_back_to_the_nearest_puzzles_far_away(session):
    add_puzzles(session, [2900, 2950])

    assert next_puzzle(session, rng=random.Random(1)).rating in (2900, 2950)


def test_skips_tried_puzzles(session):
    add_puzzles(session, [1500, 1510])
    session.add(
        PuzzleAttempt(
            puzzle_id="lichess-1500-0",
            solved=True,
            rating_before=1500,
            rating_after=1510,
            deviation_after=200,
        )
    )
    session.commit()

    for seed in range(10):
        assert next_puzzle(session, rng=random.Random(seed)).id == "lichess-1510-1"
