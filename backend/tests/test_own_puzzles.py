from datetime import UTC, datetime, timedelta

import chess
import pytest

from analysis.tags import tags_version
from db.models import Game, GameAnalysis, Player, Puzzle, PuzzleReview
from importer.store import store_games
from player_profile.daily import build_daily, local_day
from puzzles import own, review
from puzzles.service import attempt, current_rating, next_puzzle
from tests.test_store import raw_game

GAME_ID = "chesscom-live-1"  # player_a_example (white) is mated after 14 plies
NOW = datetime(2026, 12, 10, 12, 0)


def move_entry(board: chess.Board, ply: int, uci: str, **extra) -> dict:
    color = "white" if board.turn == chess.WHITE else "black"
    lines = extra.pop("lines", [])
    board.push_uci(uci)
    return {
        "ply": ply,
        "color": color,
        "uci": uci,
        "fenAfter": board.fen(),
        "classification": extra.pop("classification", "none"),
        "lines": lines,
        "phase": "opening",
        "missedMotifs": extra.pop("missedMotifs", []),
    }


def analysis_result(game: Game, mistake_ply: int, best: str, best_cp: int, second_cp: int):
    """A finished analysis where one white move is a mistake with the given engine lines."""
    board = chess.Board(game.initial_fen)
    moves = []
    for move in game.moves:
        extra = {}
        if move.ply == mistake_ply:
            extra = {
                "classification": "blunder",
                "missedMotifs": ["fork"],
                "lines": [
                    {"rank": 1, "eval": {"cp": best_cp}, "pv": [best]},
                    {"rank": 2, "eval": {"cp": second_cp}, "pv": ["a2a3"]},
                ],
            }
        moves.append(move_entry(board, move.ply, move.uci, **extra))
    # Marked as tagged with the current rules, so it is used as it is.
    return {"initialFen": game.initial_fen, "moves": moves, "tagsVersion": tags_version()}


@pytest.fixture
def game(session) -> Game:
    session.add(Player(username="player_a_example"))
    store_games(session, [raw_game()])
    session.commit()
    return session.get(Game, GAME_ID)


def analyse(session, game: Game, **kwargs) -> None:
    # Ply 7 is White's 4th move (after 3...Nd4); Nxe5 is played, the "best" move is c2c3.
    result = analysis_result(game, mistake_ply=7, best="c2c3", **kwargs)
    session.add(GameAnalysis(game=game, status="done", result=result))
    session.commit()


def test_clear_own_mistake_becomes_a_puzzle(session, game):
    analyse(session, game, best_cp=300, second_cp=0)

    assert own.extract_pending(session) == 1
    puzzle = session.get(Puzzle, own.puzzle_id(GAME_ID, 7))
    assert puzzle.source == "own-game"
    opponent_move = game.moves[5].uci  # ply 6
    assert puzzle.moves == f"{opponent_move} c2c3"
    assert puzzle.fen == game.moves[4].fen_after  # position before ply 6
    assert puzzle.rating == 1210
    assert puzzle.game_url == game.url
    assert puzzle.themes.split() == ["blunder", "opening", "fork"]
    assert session.get(PuzzleReview, puzzle.id).box == 0


def test_ambiguous_or_lost_positions_are_skipped(session, game):
    analyse(session, game, best_cp=60, second_cp=40)  # two moves nearly as good

    assert own.extract_pending(session) == 0
    # The analysis is marked, so it is not looked at again.
    assert session.get(GameAnalysis, GAME_ID).puzzles_extracted_at is not None


def test_moves_of_other_players_are_not_puzzles(session, game):
    session.delete(session.get(Player, 1))
    session.commit()
    analyse(session, game, best_cp=300, second_cp=0)

    assert own.extract_pending(session) == 0


def test_leitner_intervals():
    state = PuzzleReview(puzzle_id="x", box=0, reviews=0, lapses=0)

    review.schedule(state, True, NOW)
    assert (state.box, state.due_at) == (1, NOW + timedelta(days=1))
    review.schedule(state, True, NOW)
    assert (state.box, state.due_at) == (2, NOW + timedelta(days=3))
    review.schedule(state, False, NOW)
    assert (state.box, state.due_at, state.lapses) == (0, NOW + timedelta(days=1), 1)
    for _ in range(10):
        review.schedule(state, True, NOW)
    assert state.box == 5 and state.due_at == NOW + timedelta(days=60)
    assert state.reviews == 13


def test_due_own_puzzle_is_served_and_rescheduled_without_rating_change(session, game):
    analyse(session, game, best_cp=300, second_cp=0)
    rating_before = current_rating(session)

    puzzle = next_puzzle(session, source="own-game")
    assert puzzle.id == own.puzzle_id(GAME_ID, 7)
    result = attempt(session, puzzle, ["c2c3"])
    session.commit()

    assert result.status == "solved"
    assert result.rating_after is None
    assert current_rating(session) == rating_before
    state = session.get(PuzzleReview, puzzle.id)
    assert state.box == 1 and state.reviews == 1 and state.last_solved
    assert next_puzzle(session, source="own-game") is None  # due again tomorrow


def test_daily_plan_counts_due_reviews(session, game):
    analyse(session, game, best_cp=300, second_cp=0)

    plan = build_daily(session)

    assert plan["reviewsDue"] == 1
    kinds = [task["kind"] for task in plan["tasks"]]
    assert kinds[0] == "review" and kinds[-1] == "puzzles"
    assert plan["tasks"][0] == {
        "kind": "review",
        "target": 1,
        "done": 0,
        "source": "own-game",
        "theme": None,
    }


def test_local_day_starts_at_local_midnight():
    today, start = local_day(datetime(2026, 12, 10, 12, 0, tzinfo=UTC))

    local = start.replace(tzinfo=UTC).astimezone()
    assert local.date() == today and (local.hour, local.minute) == (0, 0)


def test_daily_counts_attempts_without_walking_all_lichess_puzzles(session):
    """With millions of Lichess puzzles, counting today's attempts must start from the
    attempts. Walking the (source, rating) index took 24 s and locked the database."""
    from sqlalchemy import event

    from player_profile.daily import _lichess_attempts_since

    statements = []
    engine = session.get_bind()

    def capture(conn, cursor, statement, parameters, context, executemany):
        if "puzzle_attempts" in statement:
            statements.append((statement, parameters))

    event.listen(engine, "before_cursor_execute", capture)
    try:
        _lichess_attempts_since(session, datetime(2026, 1, 1), None)
    finally:
        event.remove(engine, "before_cursor_execute", capture)

    statement, parameters = statements[-1]
    raw = session.connection().connection.dbapi_connection
    plan = raw.execute("EXPLAIN QUERY PLAN " + statement, parameters).fetchall()
    details = " | ".join(row[-1] for row in plan)
    assert "ix_puzzles_source_rating" not in details, details
