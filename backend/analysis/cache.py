"""Evaluation cache: one stored engine result per (position, engine, settings).

Game analysis and /api/evaluate both go through here, so going back and forth on the board or
re-analysing a game reuses earlier results.
"""

import chess
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from analysis.engine import Engine, EngineSettings, Line, PositionEval, Score
from db.models import PositionEvaluation


def _score_from(data: dict) -> Score:
    return Score(cp=data.get("cp"), mate=data.get("mate"))


def to_row(
    epd: str, engine: str, settings: EngineSettings, result: PositionEval
) -> PositionEvaluation:
    return PositionEvaluation(
        epd=epd,
        engine=engine,
        settings=settings.key(),
        depth=result.depth,
        cp=result.score.cp,
        mate=result.score.mate,
        lines=[{"rank": line.rank, **line.score.as_dict(), "pv": line.pv} for line in result.lines],
    )


def from_row(row: PositionEvaluation) -> PositionEval:
    return PositionEval(
        score=Score(cp=row.cp, mate=row.mate),
        depth=row.depth,
        lines=[
            Line(rank=line["rank"], score=_score_from(line), pv=list(line["pv"]))
            for line in row.lines
        ],
    )


def lookup(
    session: Session, board: chess.Board, engine: str, settings: EngineSettings
) -> PositionEval | None:
    row = session.scalar(
        select(PositionEvaluation).where(
            PositionEvaluation.epd == board.epd(),
            PositionEvaluation.engine == engine,
            PositionEvaluation.settings == settings.key(),
        )
    )
    return from_row(row) if row is not None else None


def evaluate_cached(
    session: Session, engine: Engine, board: chess.Board, settings: EngineSettings
) -> PositionEval:
    """Return the cached result, or ask the engine and store its answer (caller commits)."""
    cached = lookup(session, board, engine.name, settings)
    if cached is not None:
        return cached
    result = engine.evaluate(board, settings)
    try:
        with session.begin_nested():
            session.add(to_row(board.epd(), engine.name, settings, result))
    except IntegrityError:
        pass  # another request stored the same position meanwhile; its result is as good
    return result
