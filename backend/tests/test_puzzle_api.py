import pytest

from db.session import make_engine
from puzzles.lichess import read_csv, store_puzzles
from tests.test_analysis_api import make_client
from tests.test_api import import_games, load_fixture
from tests.test_puzzle_import import ROWS, csv_file

# Puzzle 00008: Black plays f2g3, then White solves e6e7 (b2b1) b3c1 (b1c1) h6c1#.
PUZZLE = "/api/puzzles/lichess-00008"


@pytest.fixture
def client(tmp_path):
    with make_client(tmp_path, lambda: None) as test_client:  # "with" runs the migrations
        engine = make_engine(f"sqlite:///{(tmp_path / 'api.db').as_posix()}")
        store_puzzles(engine, read_csv(csv_file(*ROWS)))
        engine.dispose()
        yield test_client


def attempt(client, *moves: str, puzzle: str = PUZZLE):
    return client.post(f"{puzzle}/attempt", json={"moves": list(moves)})


def test_rating_starts_at_1500_without_chesscom_games(client):
    assert client.get("/api/puzzles/rating").json() == {
        "rating": 1500.0,
        "chesscomEstimate": 1114,
        "deviation": 250.0,
        "volatility": 0.06,
        "attempts": 0,
    }


def test_rating_starts_from_the_imported_chesscom_rating(client):
    import_games(client)  # player_a_example, blitz 1210

    # Chess.com 1210 is about Lichess 1563 (ChessGoals blitz table).
    rating = client.get("/api/puzzles/rating").json()
    assert rating["rating"] == 1563.4
    assert rating["chesscomEstimate"] == 1210


def test_next_puzzle_matches_the_fixture_shape(client):
    puzzle = client.get("/api/puzzles/next", params={"theme": "hangingPiece"}).json()

    assert set(puzzle) == set(load_fixture("puzzle-next.json"))
    assert puzzle["id"] == "lichess-00008"
    assert puzzle["source"] == "lichess"
    assert puzzle["opponentMove"] == "f2g3"
    assert puzzle["playerColor"] == "white"
    assert puzzle["rating"] == 1913
    assert puzzle["chesscomEstimate"] == 1747
    assert puzzle["themes"] == ["crushing", "hangingPiece", "long", "middlegame"]


def test_next_puzzle_filters_and_404s(client):
    assert client.get("/api/puzzles/next", params={"theme": "zugzwang"}).status_code == 404
    assert client.get("/api/puzzles/next", params={"source": "own-game"}).status_code == 404
    assert client.get("/api/puzzles/next", params={"source": "chesscom"}).status_code == 422


def test_correct_moves_continue_until_solved(client):
    first = attempt(client, "e6e7").json()
    assert first == load_fixture("puzzle-attempt-continue.json") | {"opponentReply": "b2b1"}
    assert attempt(client, "e6e7", "b3c1").json()["opponentReply"] == "b1c1"

    solved = attempt(client, "e6e7", "b3c1", "h6c1").json()

    assert solved["status"] == "solved"
    assert solved["solution"] == ["e6e7", "b2b1", "b3c1", "b1c1", "h6c1"]
    assert set(solved) == set(load_fixture("puzzle-attempt-solved.json"))
    update = solved["ratingUpdate"]
    assert update["before"] == 1500.0 < update["after"]
    assert update["deviation"] < 250
    rating = client.get("/api/puzzles/rating").json()
    assert rating["rating"] == update["after"]
    assert rating["attempts"] == 1


def test_wrong_move_fails_and_lowers_the_rating(client):
    failed = attempt(client, "h6f6").json()

    assert failed["status"] == "failed"
    assert failed["opponentReply"] is None
    assert failed["solution"][0] == "e6e7"
    assert failed["ratingUpdate"]["after"] < 1500


def test_only_the_first_finished_try_counts(client):
    attempt(client, "h6f6")

    again = attempt(client, "e6e7", "b3c1", "h6c1").json()

    assert again["status"] == "solved"
    assert again["ratingUpdate"] is None
    assert client.get("/api/puzzles/rating").json()["attempts"] == 1
    # A tried puzzle is not offered again.
    assert client.get("/api/puzzles/next", params={"theme": "hangingPiece"}).status_code == 404


def test_illegal_or_missing_moves_are_422(client):
    assert attempt(client, "a1a8").status_code == 422
    assert attempt(client, "nonsense").json()["detail"] == "not a UCI move: nonsense"
    assert attempt(client).status_code == 422


def test_unknown_puzzle_is_404(client):
    assert attempt(client, "e2e4", puzzle="/api/puzzles/nope").status_code == 404


def test_daily_plan_matches_the_fixture_shape(client):
    plan = client.get("/api/daily").json()

    fixture = load_fixture("daily.json")
    assert set(plan) == set(fixture)
    assert set(plan["tasks"][-1]) == set(fixture["tasks"][0])
    # Nothing imported or analysed yet: no reviews, no motif, just rated puzzles.
    assert plan["reviewsDue"] == 0
    assert plan["tasks"] == [
        {"kind": "puzzles", "target": 5, "done": 0, "source": "lichess", "theme": None}
    ]


def test_daily_plan_counts_finished_puzzles(client):
    attempt(client, "e6e7", "b3c1", "h6c1")

    assert client.get("/api/daily").json()["tasks"][-1]["done"] == 1


def history(client, **params):
    return client.get("/api/puzzles/history", params=params).json()


def test_history_is_empty_at_first(client):
    assert history(client) == {"entries": [], "nextBefore": None}


def test_solved_puzzle_goes_into_the_history_with_the_effort(client):
    attempt(client, "a1a2")  # wrong first move: rated as a loss, not in the history yet
    assert history(client)["entries"] == []
    body = {"moves": ["e6e7", "b3c1", "h6c1"], "hintsUsed": 0, "misses": 1, "seconds": 42}
    assert client.post(f"{PUZZLE}/attempt", json=body).json()["status"] == "solved"

    (entry,) = history(client)["entries"]
    assert set(entry) == set(load_fixture("puzzle-history.json")["entries"][0])
    rating = client.get("/api/puzzles/rating").json()["rating"]
    assert entry["finishedAt"].endswith("Z")  # UTC with zone, as the contract's date-time
    assert entry | {"finishedAt": None} == {
        "id": 1,
        "puzzleId": "lichess-00008",
        "finishedAt": None,
        "source": "lichess",
        "puzzleRating": 1913,
        "themes": ["crushing", "hangingPiece", "long", "middlegame"],
        "solved": True,
        "gaveUp": False,
        "firstTry": True,
        "hintsUsed": 0,
        "misses": 1,
        "seconds": 42,
        "ratingAfter": rating,
    }


def test_a_hint_makes_a_solved_first_try_a_loss(client):
    body = {"moves": ["e6e7", "b3c1", "h6c1"], "hintsUsed": 1}
    solved = client.post(f"{PUZZLE}/attempt", json=body).json()

    assert solved["status"] == "solved"
    assert solved["ratingUpdate"]["after"] < solved["ratingUpdate"]["before"]


def test_giving_up_counts_as_a_loss_once_and_is_kept(client):
    given_up = client.post(f"{PUZZLE}/give-up", json={"hintsUsed": 2, "seconds": 9}).json()
    assert given_up["status"] == "failed"
    assert given_up["solution"] == ["e6e7", "b2b1", "b3c1", "b1c1", "h6c1"]
    assert given_up["ratingUpdate"]["after"] < given_up["ratingUpdate"]["before"]

    again = client.post(f"{PUZZLE}/give-up", json={}).json()
    assert again["ratingUpdate"] is None
    newest, oldest = history(client)["entries"]
    assert (newest["firstTry"], oldest["firstTry"]) == (False, True)
    assert oldest["gaveUp"] and not oldest["solved"]
    assert oldest["ratingAfter"] == given_up["ratingUpdate"]["after"]
    assert newest["ratingAfter"] is None and newest["hintsUsed"] is None
    assert client.post("/api/puzzles/lichess-nope/give-up", json={}).status_code == 404
    assert client.post(f"{PUZZLE}/give-up", json={"misses": -1}).status_code == 422


def test_history_pages_go_back_in_time(client):
    for _ in range(3):
        client.post(f"{PUZZLE}/give-up", json={})

    first = history(client, limit=2)
    assert [entry["id"] for entry in first["entries"]] == [3, 2]
    assert first["nextBefore"] == 2
    second = history(client, limit=2, before=first["nextBefore"])
    assert [entry["id"] for entry in second["entries"]] == [1]
    assert second["nextBefore"] is None
