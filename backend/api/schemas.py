"""Pydantic response/request models, shaped exactly like contracts/openapi.json (camelCase).

They are separate from the ORM models in db/models.py (see docs/decisions.md).
"""

import datetime as dt
from datetime import datetime
from enum import StrEnum
from typing import Annotated, Literal

import chess
from pydantic import BaseModel, ConfigDict, Field, WithJsonSchema, field_validator, model_serializer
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


class MoveRef(ApiModel):
    uci: str
    san: str


class OpeningMove(MoveRef):
    book: bool = Field(
        description="true: part of the named line of the Lichess opening list; false: "
        "continuation from Stockfish's main line (computer theory, not master practice)"
    )


class Opening(ApiModel):
    """From the Lichess opening list when the game matches a named line (the deepest one, transpositions included); otherwise the rough name from Chess.com and an empty line."""  # noqa: E501

    eco: str | None
    name: str | None
    family: str | None = Field(description="Name before the colon, e.g. 'Sicilian Defense'")
    variation: str | None = Field(description="Name after the colon, null if there is none")
    line: list[OpeningMove] = Field(
        description="Theory line from the start position, at most 20 plies: first the moves "
        "of the named line (book true), then Stockfish's main line (book false) once it has "
        "been computed for this opening. Empty without a match"
    )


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


# --- Analysis -----------------------------------------------------------------------------


class Classification(StrEnum):
    """Move quality, based on loss of win probability for the mover"""

    NONE = "none"
    INACCURACY = "inaccuracy"
    MISTAKE = "mistake"
    BLUNDER = "blunder"


# The contract's Eval is "exactly one of cp or mate"; Pydantic cannot express oneOf on fields.
EVAL_SCHEMA = {
    "type": "object",
    "description": "Engine score from White's point of view. Exactly one of cp or mate.",
    "properties": {
        "cp": {"type": "integer", "description": "Centipawns"},
        "mate": {"type": "integer", "description": "Moves to mate"},
    },
    "oneOf": [{"required": ["cp"]}, {"required": ["mate"]}],
}


class Eval(ApiModel):
    model_config = ConfigDict(json_schema_extra=lambda schema, _: schema.update(EVAL_SCHEMA))

    cp: int | None = None
    mate: int | None = None

    @model_serializer(mode="wrap")
    def _only_the_set_field(self, handler):
        # {"cp": 30} or {"mate": 2}, never both keys with one of them null.
        return {key: value for key, value in handler(self).items() if value is not None}


class AnalysisStatus(ApiModel):
    game_id: str
    status: AnalysisState
    plies_total: int | None
    plies_done: int | None
    error: str | None


class EngineSettings(ApiModel):
    name: str = Field(description="Engine name and version")
    depth: int | None
    nodes: int | None
    multi_pv: int


class EngineLine(ApiModel):
    rank: int = Field(description="1 = best")
    eval: Eval
    pv: list[str] = Field(description="Principal variation in UCI")
    pv_san: list[str]


class MoveQuality(StrEnum):
    """Move quality like Chess.com's Game Review (see backend/analysis/quality.py)"""

    BRILLIANT = "brilliant"
    GREAT = "great"
    BEST = "best"
    EXCELLENT = "excellent"
    GOOD = "good"
    BOOK = "book"
    INACCURACY = "inaccuracy"
    MISTAKE = "mistake"
    MISS = "miss"
    BLUNDER = "blunder"


class QualityCounts(ApiModel):
    brilliant: int
    great: int
    best: int
    excellent: int
    good: int
    book: int
    inaccuracy: int
    mistake: int
    miss: int
    blunder: int


class SideQualityCounts(ApiModel):
    white: QualityCounts
    black: QualityCounts


class GamePhase(StrEnum):
    """Game phase as Lichess divides a game (scalachess Divider)"""

    OPENING = "opening"
    MIDDLEGAME = "middlegame"
    ENDGAME = "endgame"


# Lichess puzzle theme names; a plain string, so new motifs need no contract change.
Motif = Annotated[str, Field(description="Tactical motif, named like the Lichess puzzle themes")]


class GamePhases(ApiModel):
    middlegame_start: int | None = Field(description="Ply of the first middlegame move")
    endgame_start: int | None = Field(description="Ply of the first endgame move")


class TimeTroubleStats(ApiModel):
    moves: int
    errors: int
    moves_otherwise: int
    errors_otherwise: int


class TimeTrouble(ApiModel):
    threshold_seconds: float
    white: TimeTroubleStats
    black: TimeTroubleStats


class AnalyzedMove(GameMove):
    eval: Eval
    win_percent: float = Field(description="White's win probability after the move, 0-100")
    win_percent_loss: float = Field(description="Loss of win probability for the mover, >= 0")
    classification: Classification
    best_move: MoveRef
    lines: list[EngineLine] = Field(description="MultiPV lines for the position BEFORE this move")
    phase: GamePhase
    in_time_trouble: bool
    missed_motifs: list[Motif]
    quality: MoveQuality = Field(
        description="Like Chess.com's Game Review; classification keeps the Lichess thresholds"
    )


class CriticalMoment(ApiModel):
    ply: int
    color: Color
    classification: Classification
    win_percent_before: float
    win_percent_after: float
    played_san: str
    best_move_san: str
    missed_motifs: list[Motif]


class Accuracy(ApiModel):
    white: float
    black: float


Done = Annotated[Literal["done"], WithJsonSchema({"type": "string", "enum": ["done"]})]


class GameAnalysis(ApiModel):
    game_id: str
    status: Done
    engine: EngineSettings
    analyzed_at: datetime
    initial_fen: str
    initial_eval: Eval
    initial_win_percent: float
    accuracy: Accuracy
    moves: list[AnalyzedMove]
    critical_moments: list[CriticalMoment] = Field(description="3-5 turning points, ordered by ply")
    phases: GamePhases
    time_trouble: TimeTrouble | None
    quality_counts: SideQualityCounts = Field(description="How often each move quality occurs")


MAX_MULTIPV = 5


class PositionRequest(ApiModel):
    fen: str = Field(description="Position in FEN; must be a legal standard-chess position")

    @field_validator("fen")
    @classmethod
    def _legal_position(cls, fen: str) -> str:
        # Invalid FENs become a normal 422 validation error.
        try:
            board = chess.Board(fen)
        except ValueError as error:
            raise ValueError(f"invalid FEN: {error}") from None
        if not board.is_valid():
            raise ValueError("invalid FEN: illegal position")
        return fen


class EvaluateRequest(PositionRequest):
    # Optional without a "default" in the schema: openapi-typescript would make it required.
    multipv: Annotated[
        int | None,
        Field(ge=1, le=MAX_MULTIPV),
        WithJsonSchema(
            {
                "type": "integer",
                "minimum": 1,
                "maximum": MAX_MULTIPV,
                "description": "Number of engine lines in `lines` (optional, default 1)",
            }
        ),
    ] = None


class PositionEvaluation(ApiModel):
    """Quick engine evaluation of one position. Same winPercent formula as the game analysis."""

    fen: str = Field(description="The evaluated position, as sent")
    eval: Eval
    win_percent: float = Field(description="White's win probability, 0-100")
    best_move: MoveRef | None = Field(
        description="null if the game is over (checkmate or stalemate)"
    )
    pv: list[MoveRef] = Field(
        description="Main line starting with bestMove, at most 6 plies; empty if the game is over"
    )
    lines: list[EngineLine] = Field(
        description="Best lines (as many as `multipv` asked for, fewer if there are fewer "
        "legal moves), same form as in the game analysis; empty if the game is over"
    )
    depth: int = Field(description="Search depth reached")


def _playable_position(fen: str) -> str:
    board = chess.Board(fen)
    if board.is_game_over():
        raise ValueError("game is over in this position")
    return fen


# Optional without a "default" in the schema: openapi-typescript would make it required.
BotEngineChoice = Annotated[
    Literal["auto", "stockfish", "maia", "own"] | None,
    WithJsonSchema(
        {
            "type": "string",
            "enum": ["auto", "stockfish", "maia", "own"],
            "description": "auto (default): Maia within its range if set up, else Stockfish. "
            "maia: always Maia (above its range like its strongest net); 503 without Maia. "
            "stockfish: never Maia. own: our own engine (engine/), never chosen by auto; "
            "503 without OWN_ENGINE_PATH.",
        }
    ),
]


class BotMoveRequest(PositionRequest):
    elo: int = Field(
        ge=100,
        le=3200,
        description="Playing strength, roughly like Chess.com Elo; 3200 = Stockfish at full "
        "strength",
    )
    engine: BotEngineChoice = None

    @field_validator("fen")
    @classmethod
    def _not_game_over(cls, fen: str) -> str:
        return _playable_position(fen)


BotEngine = Annotated[
    Literal["stockfish", "maia", "own"],
    WithJsonSchema({"type": "string", "enum": ["stockfish", "maia", "own"]}),
]


class BotMove(ApiModel):
    """A move of the bot. Maia (Lc0) plays human-like moves up to its strongest net (about
    1725 Chess.com Elo) if set up, drawn from the net's probabilities; Stockfish limits its
    own strength from 1320 Elo up and plays without limit at 3200, below 1320 a weaker move
    is chosen at random from several engine lines. Below the lowest level of each engine the
    bot sometimes plays any legal move, the more often the lower the Elo. Our own engine
    (only on request) is limited by search depth, measured against Stockfish."""

    move: MoveRef
    engine: BotEngine = Field(description="Engine that chose the move")


class BotEngineInfo(ApiModel):
    engine: BotEngine
    available: bool
    min_elo: int
    max_elo: int = Field(description="Strongest level this engine plays (Chess.com scale)")
    detail: str | None = Field(description="Why the engine is not available, else null")


class BotEngines(ApiModel):
    engines: list[BotEngineInfo]


# --- Puzzles ------------------------------------------------------------------------------

PuzzleSource = Annotated[
    Literal["lichess", "own-game"],
    WithJsonSchema({"type": "string", "enum": ["lichess", "own-game"]}),
]


class Puzzle(ApiModel):
    id: str
    source: PuzzleSource
    fen: str = Field(description="Position BEFORE the opponent's triggering move")
    opponent_move: str = Field(
        description="UCI move the frontend plays automatically before the player moves"
    )
    player_color: Color
    rating: int = Field(description="Difficulty on the Lichess puzzle scale")
    chesscom_estimate: int = Field(
        description="The same difficulty roughly on the Chess.com scale (ChessGoals table, "
        "see backend/analysis/rating_scale.py)"
    )
    themes: list[str]
    game_url: str | None


# Optional in requests, documented as a plain integer (not "or null") like in the contract.
Count = Annotated[int | None, WithJsonSchema({"type": "integer", "minimum": 0})]


class PuzzleEffort(ApiModel):
    """What the client counted during the current try (optional, for the history)."""

    hints_used: Count = Field(
        default=None,
        ge=0,
        description="Hints shown so far. Any hint before the first finished try makes it a "
        "loss for the rating, even if the puzzle is then solved.",
    )
    misses: Count = Field(
        default=None,
        ge=0,
        description="Wrong moves taken back so far in this try",
    )
    seconds: Count = Field(
        default=None,
        ge=0,
        description="Seconds since the puzzle was shown",
    )


class PuzzleAttemptRequest(PuzzleEffort):
    moves: list[str] = Field(
        description="All player moves so far (UCI), not including opponent moves"
    )


class PuzzleGiveUpRequest(PuzzleEffort):
    pass


class RatingUpdate(ApiModel):
    before: float
    after: float
    deviation: float


AttemptStatus = Annotated[
    Literal["continue", "solved", "failed"],
    WithJsonSchema(
        {
            "type": "string",
            "enum": ["continue", "solved", "failed"],
            "description": "continue: last move correct, play opponentReply next; solved; failed",
        }
    ),
]


class PuzzleAttemptResult(ApiModel):
    status: AttemptStatus
    opponent_reply: str | None
    solution: list[str] | None
    rating_update: RatingUpdate | None


class PuzzleHistoryEntry(ApiModel):
    """A finished puzzle: solved (maybe after misses or hints) or given up."""

    id: int = Field(description="Entry id; pass it as `before` for older entries")
    puzzle_id: str
    finished_at: datetime
    source: PuzzleSource
    puzzle_rating: int = Field(description="Difficulty as in the puzzle database (Lichess scale)")
    themes: list[str]
    solved: bool
    gave_up: bool
    first_try: bool = Field(description="First finished try of this puzzle (the rated one)")
    hints_used: int | None = Field(description="null for entries from before this was recorded")
    misses: int | None = Field(description="null for entries from before this was recorded")
    seconds: int | None = Field(description="null for entries from before this was recorded")
    rating_after: float | None = Field(
        description="Own puzzle rating after this puzzle; null if it did not change the rating"
    )


class PuzzleHistory(ApiModel):
    entries: list[PuzzleHistoryEntry] = Field(description="Newest first")
    next_before: int | None = Field(
        description="Pass as `before` to get the next (older) page; null on the last page"
    )


class PuzzleRating(ApiModel):
    rating: float = Field(description="Own puzzle rating on the Lichess puzzle scale")
    chesscom_estimate: int = Field(description="The same rating roughly on the Chess.com scale")
    deviation: float
    volatility: float
    attempts: int


TimeClass = Literal["bullet", "blitz", "rapid", "daily"]


class PhaseStats(ApiModel):
    moves: int
    inaccuracies: int
    mistakes: int
    blunders: int
    average_win_percent_loss: float | None


class ProfilePhases(ApiModel):
    opening: PhaseStats
    middlegame: PhaseStats
    endgame: PhaseStats


class AccuracyPoint(ApiModel):
    game_id: str
    played_at: datetime
    time_class: TimeClass
    color: Color
    accuracy: float


class MotifCount(ApiModel):
    motif: Motif
    missed: int


class OpeningStats(ApiModel):
    opening: Opening
    color: Color
    games: int
    wins: int
    draws: int
    losses: int
    average_accuracy: float | None


class ProfileTimeTrouble(ApiModel):
    moves: int
    errors: int
    moves_otherwise: int
    errors_otherwise: int
    games_lost_on_time: int


class RatingPoint(ApiModel):
    game_id: str
    played_at: datetime
    time_class: TimeClass
    rating: int = Field(description="Own Chess.com rating in this game")


class ResultCounts(ApiModel):
    wins: int
    draws: int
    losses: int


class TimeClassResults(ResultCounts):
    time_class: TimeClass


class ProfileResults(ApiModel):
    total: ResultCounts
    white: ResultCounts
    black: ResultCounts
    by_time_class: list[TimeClassResults] = Field(description="Only time classes with games")


class ProfileStreaks(ApiModel):
    longest_win_streak: int
    current_win_streak: int = Field(description="Wins in a row up to the latest game")
    wins_after_loss: int = Field(description="Wins right after a loss")


class RatingRecord(ApiModel):
    game_id: str
    played_at: datetime
    time_class: TimeClass
    rating: int


class OpponentRecord(ApiModel):
    game_id: str
    played_at: datetime
    opponent: str
    rating: int = Field(description="The opponent's Chess.com rating in that game")


class MovesRecord(ApiModel):
    game_id: str
    played_at: datetime
    moves: int


class ProfileRecords(ApiModel):
    highest_rating: RatingRecord | None
    strongest_opponent_beaten: OpponentRecord | None
    fastest_mate: MovesRecord | None = Field(
        description="Own win by checkmate with the fewest own moves"
    )
    longest_game: MovesRecord | None = Field(description="Most moves (full moves)")


class OpeningFamilyStats(ResultCounts):
    family: str = Field(
        description="Opening name up to the colon or the first word like Opening, Defense, "
        "Game (e.g. 'Sicilian Defense')"
    )
    games: int


class PlayerProfile(ApiModel):
    username: str
    time_class: TimeClass | None
    games_total: int
    games_analyzed: int
    average_accuracy: float | None
    accuracy_history: list[AccuracyPoint] = Field(description="One point per analyzed game")
    phases: ProfilePhases
    motifs: list[MotifCount] = Field(description="Most often missed first")
    openings: list[OpeningStats] = Field(description="Most played first")
    time_trouble: ProfileTimeTrouble
    rating_history: list[RatingPoint] = Field(description="Own rating per game, oldest first")
    results: ProfileResults
    streaks: ProfileStreaks = Field(description="Over all games in the filter, oldest first")
    records: ProfileRecords
    opening_families: list[OpeningFamilyStats] = Field(description="Most played first")


# --- Daily plan ---------------------------------------------------------------------------

DailyTaskKind = Annotated[
    Literal["review", "motif", "puzzles"],
    WithJsonSchema(
        {
            "type": "string",
            "enum": ["review", "motif", "puzzles"],
            "description": "review: own mistakes due for repetition; motif: Lichess puzzles "
            "on the most often missed motif; puzzles: further rated Lichess puzzles",
        }
    ),
]


class DailyTask(ApiModel):
    """One task of today. Fetch its puzzles with GET /api/puzzles/next?source=...&theme=..."""

    kind: DailyTaskKind
    target: int = Field(description="Puzzles to do today")
    done: int = Field(description="Puzzles finished today, at most target")
    source: PuzzleSource
    theme: str | None = Field(description="Theme filter for /api/puzzles/next; null = none")


class DailyPlan(ApiModel):
    date: dt.date = Field(description="Local calendar day of the backend")
    reviews_due: int = Field(description="Own-game puzzles due now (may exceed the review target)")
    tasks: list[DailyTask]


# --- Explanations -------------------------------------------------------------------------

ExplainProvider = Annotated[
    Literal["claude", "ollama"],
    WithJsonSchema({"type": "string", "enum": ["claude", "ollama"]}),
]


class MoveExplanation(ApiModel):
    """A move explained in words by a language model, from the Stockfish analysis only.

    Every move named in the text was checked against the engine lines."""

    game_id: str
    ply: int
    text: str = Field(description="German, two to four sentences")
    provider: ExplainProvider
    model: str = Field(description="Model name as configured, e.g. claude-opus-5-5")
    cached: bool = Field(description="true if the stored explanation was returned")


class ExplainWarmup(ApiModel):
    """Answer to the warm-up request: the model loads in the background (issue #93)."""

    provider: ExplainProvider | None = Field(description="null: no language model configured")
    model: str | None
    warming: bool = Field(
        description="true: a local model (Ollama) is being loaded now; false: nothing to "
        "load (Claude, or none configured)"
    )
