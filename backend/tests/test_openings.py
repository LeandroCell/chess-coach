import sys
from datetime import datetime
from pathlib import Path

import chess
import pytest

from analysis.engine import Engine, analysis_settings
from analysis.jobs import default_engine
from db.models import Base, Game, GameMove, OpeningTheory
from db.session import make_engine, make_session_factory
from openings.book import OpeningBook, read_tsv
from openings.games import game_opening, name_opening, name_pending, opening_dict
from openings.theory import THEORY_PLIES, continuation, fill_theory

BOOK = OpeningBook(read_tsv(Path(__file__).with_name("openings") / "mini.tsv"))


def test_deepest_named_position_wins():
    found = BOOK.classify(chess.STARTING_FEN, "e2e4 e7e5 g1f3 b8c6 f1c4 c6d4 f3e5".split())
    assert found.name == "Italian Game: Blackburne-Kostić Gambit"
    assert (found.family, found.variation) == ("Italian Game", "Blackburne-Kostić Gambit")
    assert found.line == ("e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "c6d4")


def test_transpositions_find_the_same_name():
    # 1. Nf3 Nc6 2. e4 e5 reaches the King's Knight Opening: Normal Variation.
    found = BOOK.classify(chess.STARTING_FEN, "g1f3 b8c6 e2e4 e7e5".split())
    assert found.name == "King's Knight Opening: Normal Variation"


def test_unknown_openings_and_book_positions():
    assert BOOK.classify(chess.STARTING_FEN, ["h2h4", "a7a5"]) is None
    board = chess.Board()
    board.push_uci("d2d4")
    assert BOOK.in_book(board)
    board.push_uci("h7h5")
    assert not BOOK.in_book(board)


def test_opening_dict_adds_san_and_splits_the_name():
    opening = opening_dict(
        "D00", "Queen's Pawn Game: Accelerated London System", chess.STARTING_FEN, "d2d4 d7d5 c1f4"
    )
    assert opening["family"] == "Queen's Pawn Game"
    assert [move["san"] for move in opening["line"]] == ["d4", "d5", "Bf4"]
    assert all(move["book"] for move in opening["line"])
    assert opening_dict(None, None, chess.STARTING_FEN, None) == {
        "eco": None,
        "name": None,
        "family": None,
        "variation": None,
        "line": [],
    }


def make_game(game_id, ucis, name="Queens Pawn Opening"):
    board = chess.Board()
    moves = []
    for ply, uci in enumerate(ucis, start=1):
        move = chess.Move.from_uci(uci)
        san = board.san(move)
        board.push(move)
        moves.append(
            GameMove(
                ply=ply,
                move_number=(ply + 1) // 2,
                color="white" if ply % 2 else "black",
                san=san,
                uci=uci,
                fen_after=board.fen(),
            )
        )
    return Game(
        id=game_id,
        source="chesscom",
        url=None,
        played_at=datetime(2026, 12, 1),
        time_control="600",
        time_class="rapid",
        white_username="a",
        black_username="b",
        result="1-0",
        termination="resignation",
        eco="D00",
        opening_name=name,
        ply_count=len(ucis),
        initial_fen=chess.STARTING_FEN,
        pgn="",
        moves=moves,
    )


def test_old_games_get_named_once(session):
    session.add(make_game("g1", "d2d4 d7d5 c1f4 g8f6".split()))
    session.add(make_game("g2", "h2h4 a7a5".split(), name="Kadas Opening"))
    session.commit()

    assert name_pending(session, BOOK) == 2
    assert name_pending(session, BOOK) == 0
    london, kadas = session.get(Game, "g1"), session.get(Game, "g2")
    assert london.opening_name == "Queen's Pawn Game: Accelerated London System"
    assert london.opening_line == "d2d4 d7d5 c1f4"
    assert (kadas.opening_name, kadas.opening_line) == ("Kadas Opening", None)
    assert kadas.opening_named_at is not None


def test_without_a_book_nothing_happens(session):
    session.add(make_game("g1", ["d2d4"]))
    session.commit()
    assert name_pending(session) == 0  # conftest points to an empty book folder
    game = session.get(Game, "g1")
    name_opening(game, BOOK)  # 1. d4 alone ends no named line of the mini book
    assert (game.opening_name, game.opening_line) == ("Queens Pawn Opening", None)


FAKE_ENGINE = [sys.executable, str(Path(__file__).with_name("fake_uci.py"))]


@pytest.fixture
def session_factory(tmp_path):
    engine = make_engine(f"sqlite:///{(tmp_path / 'theory.db').as_posix()}")
    Base.metadata.create_all(engine)
    yield make_session_factory(engine)
    engine.dispose()


def test_named_lines_are_continued_once_with_the_engine(session_factory, monkeypatch):
    monkeypatch.setenv("CHESS_COACH_OPENING_THEORY", "1")
    with session_factory() as session:
        session.add(make_game("g1", "d2d4 d7d5 c1f4 g8f6".split()))
        session.add(make_game("g2", "d2d4 d7d5 c1f4 b8c6".split()))
        name_pending(session, BOOK)
        session.commit()

    assert fill_theory(session_factory, lambda: Engine(FAKE_ENGINE)) == 1  # one shared line
    assert fill_theory(session_factory, lambda: Engine(FAKE_ENGINE)) == 0

    with session_factory() as session:
        opening = game_opening(session.get(Game, "g1"))
        line = opening["line"]
        assert len(line) == THEORY_PLIES
        assert [move["book"] for move in line[:3]] == [True, True, True]
        assert not any(move["book"] for move in line[3:])
        board = chess.Board()
        for move in line:  # one legal line from the start position
            assert board.san(chess.Move.from_uci(move["uci"])) == move["san"]
            board.push_uci(move["uci"])
        assert session.get(OpeningTheory, "d2d4 d7d5 c1f4").engine


def test_no_theory_without_an_engine_or_when_switched_off(session_factory, monkeypatch):
    with session_factory() as session:
        session.add(make_game("g1", "d2d4 d7d5 c1f4".split()))
        name_pending(session, BOOK)
        session.commit()

    assert fill_theory(session_factory, lambda: Engine(FAKE_ENGINE)) == 0  # conftest: off

    monkeypatch.setenv("CHESS_COACH_OPENING_THEORY", "1")
    monkeypatch.setenv("STOCKFISH_PATH", "")
    assert fill_theory(session_factory, default_engine) == 0
    with session_factory() as session:
        assert game_opening(session.get(Game, "g1"))["line"][-1]["book"] is True


def test_continuation_stops_when_the_game_is_over(session):
    fools_mate = "f2f3 e7e5 g2g4 d8h4".split()
    with Engine(FAKE_ENGINE) as engine:
        assert continuation(session, engine, fools_mate, analysis_settings()) == []
