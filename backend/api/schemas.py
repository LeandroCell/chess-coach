"""Pydantic response/request models, shaped exactly like contracts/openapi.json (camelCase).

They are separate from the ORM models in db/models.py (see docs/decisions.md).
"""

from datetime import datetime
from enum import StrEnum
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, WithJsonSchema
from pydantic.alias_generators import to_camel


# Named enums become their own schemas ($ref), as in the contract.
class JobStatus(StrEnum):
    QUEUED = "queued"
    RUNNING = "running"
    DONE = "done"
    FAILED = "failed"


class AnalysisState(StrEnum):
    """none = never requested"""

    NONE = "none"
    QUEUED = "queued"
    RUNNING = "running"
    DONE = "done"
    FAILED = "failed"


class Color(StrEnum):
    WHITE = "white"
    BLACK = "black"


# Pydantic renders a one-value Literal as "const"; the contract uses a one-value "enum".
Source = Annotated[Literal["chesscom"], WithJsonSchema({"type": "string", "enum": ["chesscom"]})]


class ApiModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class Error(ApiModel):
    detail: str = Field(description="Human-readable error message")


class Player(ApiModel):
    username: str
    rating: int | None


class Opening(ApiModel):
    eco: str | None
    name: str | None


class ImportRequest(ApiModel):
    username: str = Field(description="Chess.com username")
    since: str | None = Field(
        default=None,
        pattern=r"^\d{4}-\d{2}$",
        description="Optional first month to import, YYYY-MM",
    )


class ImportJob(ApiModel):
    id: str
    username: str
    status: JobStatus
    archives_total: int | None = Field(description="Monthly archives to fetch; null until known")
    archives_done: int
    games_imported: int
    error: str | None
    started_at: datetime
    finished_at: datetime | None


class GameSummary(ApiModel):
    id: str
    source: Source
    url: str | None
    played_at: datetime
    time_control: str = Field(description="Chess.com format, e.g. '300' or '180+2'")
    time_class: Literal["bullet", "blitz", "rapid", "daily"]
    white: Player
    black: Player
    result: Literal["1-0", "0-1", "1/2-1/2", "*"]
    termination: str = Field(
        description="e.g. checkmate, resignation, timeout, agreement, stalemate"
    )
    opening: Opening
    ply_count: int
    analysis_status: AnalysisState


class GameList(ApiModel):
    items: list[GameSummary]
    total: int
    limit: int
    offset: int


class GameMove(ApiModel):
    ply: int = Field(description="1-based half-move index")
    move_number: int
    color: Color
    san: str
    uci: str
    fen_after: str
    clock_seconds: float | None = Field(description="Remaining clock after the move, from PGN %clk")
    time_spent_seconds: float | None = Field(
        description="Time used for this move (increment not subtracted)"
    )


class GameDetail(GameSummary):
    initial_fen: str
    pgn: str = Field(description="Original PGN")
    moves: list[GameMove]
