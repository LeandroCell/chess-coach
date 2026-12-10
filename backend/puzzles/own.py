"""Own mistakes as puzzles: positions from analysed games where we missed a clear best move.

A puzzle is taken from one of our own moves (the side whose username is an imported account)
when the analysis classified it as a mistake or blunder and the best move was clearly the
only good one: its win chance for the mover is at least UNIQUE_GAP points above the second
engine line, and the position was not already lost (best line at least MIN_WIN_PERCENT).
Like Lichess puzzles, the puzzle starts one ply earlier, so the opponent's move is played
first; the solution is the single best move.
"""

import chess
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from analysis.engine import Score
from analysis.scoring import win_percent
from analysis.tags import add_tags
from db.models import Game, GameAnalysis, Player, Puzzle, PuzzleReview, utcnow

SOURCE = "own-game"
CLASSIFICATIONS = ("mistake", "blunder")
UNIQUE_GAP = 10.0
MIN_WIN_PERCENT = 20.0


def puzzle_id(game_id: str, ply: int) -> str:
    return f"own-{game_id}-{ply}"


def _mover_win_percent(eval_: dict, white_to_move: bool) -> float:
    white = win_percent(Score(cp=eval_.get("cp"), mate=eval_.get("mate")), white_to_move)
    return white if white_to_move else 100 - white


def own_colors(session: Session, game: Game) -> set[str]:
    names = {name.lower() for name in session.scalars(select(Player.username))}
    colors = set()
    if game.white_username.lower() in names:
        colors.add("white")
    if game.black_username.lower() in names:
        colors.add("black")
    return colors


def puzzles_from_analysis(game: Game, result: dict, colors: set[str]) -> list[Puzzle]:
    """Own-game puzzles for one analysed game (not yet added to a session)."""
    moves = result["moves"]
    fen_before = [result["initialFen"]] + [move["fenAfter"] for move in moves]
    puzzles = []
    for index, move in enumerate(moves):
        if index == 0 or move["color"] not in colors:
            continue  # needs an opponent move before it
        if move["classification"] not in CLASSIFICATIONS or len(move["lines"]) < 2:
            continue
        white_to_move = move["color"] == "white"
        best, second = move["lines"][0], move["lines"][1]
        if not best["pv"] or best["pv"][0] == move["uci"]:
            continue
        best_chance = _mover_win_percent(best["eval"], white_to_move)
        second_chance = _mover_win_percent(second["eval"], white_to_move)
        if best_chance < MIN_WIN_PERCENT or best_chance - second_chance < UNIQUE_GAP:
            continue
        start_fen = fen_before[index - 1]
        opponent_move = moves[index - 1]["uci"]
        board = chess.Board(start_fen)
        board.push_uci(opponent_move)
        if chess.Move.from_uci(best["pv"][0]) not in board.legal_moves:
            continue  # should not happen; never store a broken puzzle
        rating = game.white_rating if white_to_move else game.black_rating
        puzzles.append(
            Puzzle(
                id=puzzle_id(game.id, move["ply"]),
                source=SOURCE,
                fen=start_fen,
                moves=f"{opponent_move} {best['pv'][0]}",
                rating=rating or 1500,
                game_url=game.url,
                themes=" ".join([move["classification"], move["phase"], *move["missedMotifs"]]),
            )
        )
    return puzzles


def extract_pending(session: Session) -> int:
    """Create puzzles (and their review entries) for finished analyses not yet looked at.

    Cheap when there is nothing to do, so it runs before puzzles or the daily plan are
    served. Returns the number of new puzzles; the caller commits.
    """
    pending = session.scalars(
        select(GameAnalysis).where(
            GameAnalysis.status == "done", GameAnalysis.puzzles_extracted_at.is_(None)
        )
    ).all()
    created = 0
    for analysis in pending:
        game = analysis.game
        result = analysis.result
        if "phases" not in result:  # stored before contract v2
            result = add_tags(result, game.time_control)
        for puzzle in puzzles_from_analysis(game, result, own_colors(session, game)):
            if session.get(Puzzle, puzzle.id) is None:
                session.add(puzzle)
                session.add(PuzzleReview(puzzle_id=puzzle.id, due_at=game.played_at))
                created += 1
        analysis.puzzles_extracted_at = utcnow()
    session.flush()
    return created


def own_puzzle_count(session: Session) -> int:
    return session.scalar(select(func.count()).select_from(Puzzle).where(Puzzle.source == SOURCE))
