from datetime import datetime
from pathlib import Path

import chess

from db.models import Game, GameMove
from openings.book import OpeningBook, read_tsv
from openings.games import name_opening, name_pending, opening_dict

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
