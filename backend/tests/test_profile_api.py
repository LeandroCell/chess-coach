import pytest

from analysis.engine import Engine
from tests.test_analysis_api import FAKE_ENGINE, GAME, make_client
from tests.test_api import import_games, load_fixture

PLAYER = "player_a_example"  # White in the fixture game, which Black wins by mate


@pytest.fixture
def empty_client(tmp_path, monkeypatch):
    monkeypatch.setenv("CHESS_COACH_ANALYSIS_DEPTH", "3")
    with make_client(tmp_path, lambda: Engine(FAKE_ENGINE)) as test_client:
        yield test_client


@pytest.fixture
def client(empty_client):
    import_games(empty_client)
    return empty_client


def test_no_import_is_404(empty_client):
    assert empty_client.get("/api/profile").status_code == 404


def test_unknown_player_is_404(client):
    assert client.get("/api/profile", params={"username": "nobody_here"}).status_code == 404


def test_profile_before_any_analysis(client):
    profile = client.get("/api/profile").json()  # default: the imported account

    assert set(profile) == set(load_fixture("profile.json"))
    assert profile["username"] == PLAYER
    assert profile["gamesTotal"] == 1
    assert profile["gamesAnalyzed"] == 0
    assert profile["averageAccuracy"] is None
    assert profile["phases"]["opening"]["moves"] == 0
    assert profile["phases"]["opening"]["averageWinPercentLoss"] is None
    [opening] = profile["openings"]
    assert opening["color"] == "white"
    assert (opening["games"], opening["wins"], opening["losses"]) == (1, 0, 1)
    assert opening["averageAccuracy"] is None
    assert profile["timeTrouble"]["gamesLostOnTime"] == 0
    # The fixture game: player_a_example (White, 1210) lost to a mate in 7 moves.
    assert profile["results"]["total"] == {"wins": 0, "draws": 0, "losses": 1}
    assert [point["rating"] for point in profile["ratingHistory"]] == [1210]
    assert profile["records"]["strongestOpponentBeaten"] is None
    assert profile["records"]["longestGame"]["moves"] == 7
    assert profile["openingFamilies"] == []  # the fixture game has no opening name


def test_profile_counts_own_moves_of_analyzed_games(client):
    client.post(f"{GAME}/analysis")
    analysis = client.get(f"{GAME}/analysis").json()

    profile = client.get("/api/profile", params={"username": PLAYER.upper()}).json()

    assert profile["gamesAnalyzed"] == 1
    [point] = profile["accuracyHistory"]
    assert point["color"] == "white"
    assert point["accuracy"] == analysis["accuracy"]["white"]
    assert profile["averageAccuracy"] == analysis["accuracy"]["white"]
    white_moves = [m for m in analysis["moves"] if m["color"] == "white"]
    assert profile["phases"]["opening"]["moves"] == len(white_moves) == 7
    errors = sum(m["classification"] != "none" for m in white_moves)
    stats = profile["phases"]["opening"]
    assert stats["inaccuracies"] + stats["mistakes"] + stats["blunders"] == errors
    trouble = profile["timeTrouble"]
    assert trouble["moves"] + trouble["movesOtherwise"] == 7
    assert trouble["errors"] + trouble["errorsOtherwise"] == errors


def test_time_class_filter(client):
    profile = client.get("/api/profile", params={"timeClass": "rapid"}).json()
    assert profile["timeClass"] == "rapid"
    assert profile["gamesTotal"] == 0
    assert profile["openings"] == []
    assert client.get("/api/profile", params={"timeClass": "classical"}).status_code == 422
