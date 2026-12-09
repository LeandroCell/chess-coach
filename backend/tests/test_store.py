from pathlib import Path

from sqlalchemy import func, select

from db.models import Game, GameMove
from importer.store import game_id, opening_name, store_games, termination

FIXTURES = Path(__file__).resolve().parents[2] / "contracts" / "fixtures"
PGN = (FIXTURES / "game-0001.pgn").read_text(encoding="utf-8")


def raw_game(number: int = 1, **overrides) -> dict:
    """A game object shaped like the monthly archive response."""
    return {
        "url": f"https://www.chess.com/game/live/{number}",
        "pgn": PGN,
        "time_control": "300",
        "end_time": 1795895000,
        "rules": "chess",
        "time_class": "blitz",
        "white": {"username": "player_a_example", "rating": 1210, "result": "checkmated"},
        "black": {"username": "opponent_example", "rating": 1185, "result": "win"},
    } | overrides


def test_stores_game_with_moves(session):
    assert store_games(session, [raw_game()]) == 1
    session.commit()

    game = session.get(Game, "chesscom-live-1")
    assert game.result == "0-1"
    assert game.termination == "checkmate"
    assert game.eco == "C50"
    assert game.white_rating == 1210
    assert game.ply_count == 14 == len(game.moves)
    assert game.moves[-1].san == "Nf3#"
    assert game.moves[-1].clock_seconds == 278.6


def test_same_game_is_stored_once(session):
    store_games(session, [raw_game(1), raw_game(2)])
    session.commit()

    assert store_games(session, [raw_game(2), raw_game(3)]) == 1
    session.commit()
    assert session.scalar(select(func.count()).select_from(Game)) == 3


def test_variants_are_skipped(session):
    assert store_games(session, [raw_game(rules="chess960")]) == 0


def test_deleting_game_deletes_moves(session):
    store_games(session, [raw_game()])
    session.commit()

    session.delete(session.get(Game, "chesscom-live-1"))
    session.commit()

    assert session.scalar(select(func.count()).select_from(GameMove)) == 0


def test_game_id_keeps_live_and_daily_apart():
    assert game_id(raw_game(5)) == "chesscom-live-5"
    assert game_id({"url": "https://www.chess.com/game/daily/5"}) == "chesscom-daily-5"


def test_termination_for_draws_and_unknown_codes():
    draw = {"white": {"result": "repetition"}, "black": {"result": "repetition"}}
    odd = {"white": {"result": "win"}, "black": {"result": "kingofthehill"}}

    assert termination(draw) == "repetition"
    assert termination(odd) == "kingofthehill"


def test_opening_name_from_eco_url():
    assert opening_name("https://www.chess.com/openings/Petrovs-Defense") == "Petrovs Defense"
    assert opening_name(None) is None
