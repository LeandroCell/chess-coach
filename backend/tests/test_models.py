from datetime import datetime

import pytest
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from db.models import Game, ImportRun, Player


def make_game(**overrides) -> Game:
    values = dict(
        id="chesscom-0001",
        source="chesscom",
        url="https://www.chess.com/game/live/0000000000",
        played_at=datetime(2026, 11, 28, 19, 43, 5),
        time_control="300",
        time_class="blitz",
        white_username="player_a_example",
        white_rating=1210,
        black_username="opponent_example",
        black_rating=1185,
        result="0-1",
        termination="checkmate",
        eco="C50",
        opening_name="Italian Game",
        ply_count=14,
        initial_fen="rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        pgn="1. e4 e5 0-1",
    )
    return Game(**(values | overrides))


def test_import_run_links_player_and_games(session):
    player = Player(username="aicev2")
    run = ImportRun(player=player)
    session.add(make_game(import_run=run))
    session.commit()

    assert run.status == "queued"
    assert run.archives_done == 0
    assert run.started_at is not None
    assert [game.id for game in run.games] == ["chesscom-0001"]


def test_usernames_are_case_insensitive(session):
    session.add(Player(username="JstnChessIl"))
    session.commit()

    assert session.scalars(select(Player).where(Player.username == "jstnchessil")).one()

    session.add(Player(username="jstnchessil"))
    with pytest.raises(IntegrityError):
        session.commit()


def test_game_id_is_unique(session):
    session.add(make_game())
    session.commit()

    session.add(make_game(url=None))
    with pytest.raises(IntegrityError):
        session.flush()


def test_enum_columns_reject_unknown_values(session):
    session.add(make_game(time_class="classical"))
    with pytest.raises(IntegrityError):
        session.commit()


def test_deleting_import_run_keeps_games(session):
    run = ImportRun(player=Player(username="aicev2"))
    session.add(make_game(import_run=run))
    session.commit()

    session.delete(run)
    session.commit()
    session.expire_all()

    assert session.get(Game, "chesscom-0001").import_run_id is None
