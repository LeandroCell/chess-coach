from datetime import datetime, timedelta

import pytest

from db.models import Game
from player_profile.records import opening_family, summarize

START = datetime(2026, 12, 1, 12, 0)


def game(
    index,
    result,
    *,
    white="me",
    black="other",
    ply=40,
    termination="resignation",
    white_rating=1000,
    black_rating=1100,
    opening=None,
    time_class="blitz",
):
    return Game(
        id=f"g{index}",
        played_at=START + timedelta(hours=index),
        time_class=time_class,
        white_username=white,
        black_username=black,
        white_rating=white_rating,
        black_rating=black_rating,
        result=result,
        termination=termination,
        opening_name=opening,
        ply_count=ply,
    )


def outcome(g, color):
    if g.result == "1/2-1/2":
        return "draw"
    return "win" if (g.result == "1-0") == (color == "white") else "loss"


def run(games):
    rows = []
    for g in games:
        color = "white" if g.white_username == "me" else "black"
        rows.append((g, color, outcome(g, color)))
    return summarize(rows)


@pytest.mark.parametrize(
    ("name", "family"),
    [
        ("Italian Game: Two Knights Defense", "Italian Game"),
        ("Sicilian Defense Najdorf Variation 6.Be3", "Sicilian Defense"),
        ("Queens Pawn Opening Accelerated London System", "Queens Pawn Opening"),
        ("Kings Gambit Accepted", "Kings Gambit"),
        ("Ruy Lopez", "Ruy Lopez"),
        (None, None),
    ],
)
def test_opening_family(name, family):
    assert opening_family(name) == family


def test_results_and_streaks():
    games = [
        game(1, "1-0"),
        game(2, "0-1"),
        game(3, "1-0"),
        game(4, "0-1", white="other", black="me"),
        game(5, "1-0"),
        game(6, "1/2-1/2", time_class="rapid"),
        game(7, "0-1"),
        game(8, "1-0"),
    ]
    summary = run(games)

    assert summary["results"]["total"] == {"wins": 5, "draws": 1, "losses": 2}
    assert summary["results"]["black"] == {"wins": 1, "draws": 0, "losses": 0}
    assert summary["results"]["byTimeClass"] == [
        {"timeClass": "blitz", "wins": 5, "draws": 0, "losses": 2},
        {"timeClass": "rapid", "wins": 0, "draws": 1, "losses": 0},
    ]
    assert summary["streaks"] == {
        "longestWinStreak": 3,
        "currentWinStreak": 1,
        "winsAfterLoss": 2,
    }


def test_records_and_rating_history():
    games = [
        game(1, "1-0", termination="checkmate", ply=25, black_rating=1300, opening="Ruy Lopez"),
        game(
            2,
            "0-1",
            white="other",
            black="me",
            termination="checkmate",
            ply=18,
            white_rating=1250,
            black_rating=1080,
        ),
        game(3, "0-1", ply=120, white_rating=None),
    ]
    summary = run(games)

    assert [point["rating"] for point in summary["ratingHistory"]] == [1000, 1080]
    records = summary["records"]
    assert records["highestRating"]["rating"] == 1080
    assert records["strongestOpponentBeaten"] | {"playedAt": None} == {
        "gameId": "g1",
        "playedAt": None,
        "opponent": "other",
        "rating": 1300,
    }
    assert records["fastestMate"]["gameId"] == "g2"  # 9 own moves as Black vs 13 as White
    assert records["fastestMate"]["moves"] == 9
    assert records["longestGame"]["moves"] == 60
    assert summary["openingFamilies"] == [
        {"family": "Ruy Lopez", "games": 1, "wins": 1, "draws": 0, "losses": 0}
    ]


def test_no_games():
    summary = run([])
    assert summary["ratingHistory"] == []
    assert set(summary["records"].values()) == {None}
    assert summary["streaks"]["longestWinStreak"] == 0
