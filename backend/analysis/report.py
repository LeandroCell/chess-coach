"""Turn engine evaluations of every position of a game into the contract's GameAnalysis.

The result is a plain dict in contract form (camelCase), so it can be stored as JSON and
returned by the API unchanged. Numbers shown to people are rounded to one decimal.
"""

from datetime import UTC, datetime

import chess

from analysis.engine import EngineSettings, PositionEval
from analysis.scoring import (
    MoveScore,
    classify,
    critical_plies,
    game_accuracy,
    win_percent,
    win_percent_loss,
)
from analysis.tags import add_tags
from db.models import Game


def _round(value: float) -> float:
    return round(value, 1)


def _san_line(board: chess.Board, pv: list[str]) -> list[str]:
    """SAN for a UCI line; stops at the first move that is not legal (should not happen)."""
    board = board.copy(stack=False)
    sans = []
    for uci in pv:
        move = chess.Move.from_uci(uci)
        if move not in board.legal_moves:
            break
        sans.append(board.san(move))
        board.push(move)
    return sans


def engine_lines(board: chess.Board, evaluation: PositionEval) -> list[dict]:
    """Engine lines in contract form (EngineLine), cut at the first illegal move."""
    lines = []
    for line in evaluation.lines:
        sans = _san_line(board, line.pv)
        lines.append(
            {
                "rank": line.rank,
                "eval": line.score.as_dict(),
                "pv": line.pv[: len(sans)],
                "pvSan": sans,
            }
        )
    return lines


def build_report(
    game: Game,
    evaluations: list[PositionEval],
    engine_name: str,
    settings: EngineSettings,
    analyzed_at: datetime | None = None,
) -> dict:
    """`evaluations` holds one entry per position: the start position, then after each move."""
    if len(evaluations) != len(game.moves) + 1:
        raise ValueError("need one evaluation per position, start position included")

    board = chess.Board(game.initial_fen)
    white_starts = board.turn == chess.WHITE
    initial = evaluations[0]
    percents = [win_percent(initial.score, board.turn == chess.WHITE)]
    moves, scores = [], []

    for move, before, after in zip(game.moves, evaluations[:-1], evaluations[1:], strict=True):
        mover_is_white = board.turn == chess.WHITE
        played = chess.Move.from_uci(move.uci)
        best_uci = before.best_move or move.uci
        best = {"uci": best_uci, "san": board.san(chess.Move.from_uci(best_uci))}
        lines = engine_lines(board, before)
        board.push(played)

        wp_before = percents[-1]
        wp_after = win_percent(after.score, board.turn == chess.WHITE)
        percents.append(wp_after)
        loss = win_percent_loss(wp_before, wp_after, mover_is_white)
        classification = classify(before.score, after.score, mover_is_white)
        scores.append(MoveScore(move.ply, classification, loss))
        moves.append(
            {
                "ply": move.ply,
                "moveNumber": move.move_number,
                "color": move.color,
                "san": move.san,
                "uci": move.uci,
                "fenAfter": move.fen_after,
                "clockSeconds": move.clock_seconds,
                "timeSpentSeconds": move.time_spent_seconds,
                "eval": after.score.as_dict(),
                "winPercent": _round(wp_after),
                "winPercentLoss": _round(loss),
                "classification": classification,
                "bestMove": best,
                "lines": lines,
            }
        )

    accuracy = game_accuracy(percents, white_starts)
    by_ply = {move["ply"]: (index, move) for index, move in enumerate(moves)}
    critical = []
    for ply in critical_plies(scores):
        index, move = by_ply[ply]
        critical.append(
            {
                "ply": ply,
                "color": move["color"],
                "classification": move["classification"],
                "winPercentBefore": _round(percents[index]),
                "winPercentAfter": move["winPercent"],
                "playedSan": move["san"],
                "bestMoveSan": move["bestMove"]["san"],
            }
        )

    analyzed_at = analyzed_at or datetime.now(UTC)
    report = {
        "status": "done",
        "engine": {
            "name": engine_name,
            "depth": settings.depth,
            "nodes": settings.nodes,
            "multiPv": settings.multipv,
        },
        "analyzedAt": analyzed_at.isoformat().replace("+00:00", "Z"),
        "initialFen": game.initial_fen,
        "initialEval": initial.score.as_dict(),
        "initialWinPercent": _round(percents[0]),
        # A color without moves (one-move game) counts as 100, like an untouched position.
        "accuracy": {
            color: _round(100.0 if value is None else value) for color, value in accuracy.items()
        },
        "moves": moves,
        "criticalMoments": critical,
    }
    return add_tags(report, game.time_control)
