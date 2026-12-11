"""ORM models: players, import runs, games and moves, engine evaluations, game analyses and
puzzles.

Kept separate from the API's Pydantic schemas: the API shape follows contracts/openapi.json,
the tables follow what the backend needs. All datetimes are stored as naive UTC.
"""

from datetime import UTC, datetime

from sqlalchemy import (
    JSON,
    Enum,
    ForeignKey,
    Index,
    Integer,
    MetaData,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

# Chess.com usernames are case-insensitive, but we keep the original spelling for display.
USERNAME = String(64, collation="NOCASE")

JOB_STATUSES = ("queued", "running", "done", "failed")
TIME_CLASSES = ("bullet", "blitz", "rapid", "daily")
RESULTS = ("1-0", "0-1", "1/2-1/2", "*")
COLORS = ("white", "black")
PUZZLE_SOURCES = ("lichess", "own-game")


def utcnow() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


def _enum(values: tuple[str, ...], name: str) -> Enum:
    # Stored as VARCHAR with a CHECK constraint (SQLite has no native enum type).
    return Enum(*values, name=name, native_enum=False, create_constraint=True)


class Base(DeclarativeBase):
    # Stable constraint names, so Alembic migrations can refer to them (needed on SQLite).
    metadata = MetaData(
        naming_convention={
            "ix": "ix_%(column_0_label)s",
            "uq": "uq_%(table_name)s_%(column_0_name)s",
            "ck": "ck_%(table_name)s_%(constraint_name)s",
            "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
            "pk": "pk_%(table_name)s",
        }
    )


class Player(Base):
    """A Chess.com account whose games we import (not every opponent)."""

    __tablename__ = "players"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    username: Mapped[str] = mapped_column(USERNAME, unique=True)
    created_at: Mapped[datetime] = mapped_column(default=utcnow)

    import_runs: Mapped[list["ImportRun"]] = relationship(back_populates="player")


class ImportRun(Base):
    """One import job: fetches a player's monthly archives one after another."""

    __tablename__ = "import_runs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    player_id: Mapped[int] = mapped_column(ForeignKey("players.id", ondelete="CASCADE"))
    status: Mapped[str] = mapped_column(_enum(JOB_STATUSES, "job_status"), default="queued")
    # First month to import (YYYY-MM); None means all archives.
    since: Mapped[str | None] = mapped_column(String(7))
    archives_total: Mapped[int | None]
    archives_done: Mapped[int] = mapped_column(default=0)
    games_imported: Mapped[int] = mapped_column(default=0)
    error: Mapped[str | None] = mapped_column(Text)
    started_at: Mapped[datetime] = mapped_column(default=utcnow)
    finished_at: Mapped[datetime | None]

    player: Mapped[Player] = relationship(back_populates="import_runs")
    games: Mapped[list["Game"]] = relationship(back_populates="import_run")


class Game(Base):
    """A finished game. Players are stored by username and rating, as in the contract."""

    __tablename__ = "games"
    __table_args__ = (
        Index("ix_games_white_username", "white_username"),
        Index("ix_games_black_username", "black_username"),
        Index("ix_games_played_at", "played_at"),
    )

    # Public id, e.g. "chesscom-123456789": source plus the source's own game id.
    # Also the deduplication key: a game between two tracked players is stored once.
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    source: Mapped[str] = mapped_column(_enum(("chesscom",), "game_source"))
    url: Mapped[str | None] = mapped_column(String(255))
    played_at: Mapped[datetime]
    # Chess.com format, e.g. "300" or "180+2".
    time_control: Mapped[str] = mapped_column(String(32))
    time_class: Mapped[str] = mapped_column(_enum(TIME_CLASSES, "time_class"))
    white_username: Mapped[str] = mapped_column(USERNAME)
    white_rating: Mapped[int | None]
    black_username: Mapped[str] = mapped_column(USERNAME)
    black_rating: Mapped[int | None]
    result: Mapped[str] = mapped_column(_enum(RESULTS, "game_result"))
    # e.g. checkmate, resignation, timeout, agreement, stalemate.
    termination: Mapped[str] = mapped_column(String(32))
    eco: Mapped[str | None] = mapped_column(String(3))
    opening_name: Mapped[str | None] = mapped_column(String(255))
    ply_count: Mapped[int]
    initial_fen: Mapped[str] = mapped_column(String(100))
    # Named line of the opening (UCI, space-separated) from the Lichess opening list; then
    # eco and opening_name come from there too (openings/). NULL: no match or no book.
    opening_line: Mapped[str | None] = mapped_column(Text)
    # When the opening book was asked; NULL = not yet (named at the next start).
    opening_named_at: Mapped[datetime | None]
    # Original PGN as downloaded; moves and clocks are parsed from it.
    pgn: Mapped[str] = mapped_column(Text)
    import_run_id: Mapped[int | None] = mapped_column(
        ForeignKey("import_runs.id", ondelete="SET NULL")
    )
    imported_at: Mapped[datetime] = mapped_column(default=utcnow)

    import_run: Mapped[ImportRun | None] = relationship(back_populates="games")
    moves: Mapped[list["GameMove"]] = relationship(
        back_populates="game", order_by="GameMove.ply", cascade="all, delete-orphan"
    )
    analysis: Mapped["GameAnalysis | None"] = relationship(
        back_populates="game", cascade="all, delete-orphan"
    )
    # Stockfish continuation of the named line (openings/theory.py), shared by line.
    opening_theory: Mapped["OpeningTheory | None"] = relationship(
        primaryjoin="foreign(Game.opening_line) == OpeningTheory.line", viewonly=True
    )


class GameMove(Base):
    """One half-move of a game, parsed from its PGN, with the clock after the move."""

    __tablename__ = "game_moves"

    game_id: Mapped[str] = mapped_column(
        ForeignKey("games.id", ondelete="CASCADE"), primary_key=True
    )
    ply: Mapped[int] = mapped_column(primary_key=True)  # 1-based half-move index
    move_number: Mapped[int]
    color: Mapped[str] = mapped_column(_enum(COLORS, "color"))
    san: Mapped[str] = mapped_column(String(16))
    uci: Mapped[str] = mapped_column(String(5))
    fen_after: Mapped[str] = mapped_column(String(100))
    # Remaining clock after the move (PGN %clk); None if the PGN has no clocks.
    clock_seconds: Mapped[float | None]
    # Thinking time for this move, increment not subtracted; None for daily games.
    time_spent_seconds: Mapped[float | None]

    game: Mapped[Game] = relationship(back_populates="moves")


class OpeningTheory(Base):
    """Stockfish continuation of a named opening line up to the theory length (issue #73).

    One row per book line (UCI moves from the start position, as in games.opening_line), so
    all games with the same named opening share it.
    """

    __tablename__ = "opening_theory"

    line: Mapped[str] = mapped_column(Text, primary_key=True)
    moves: Mapped[str] = mapped_column(Text)  # UCI continuation after the line, may be empty
    engine: Mapped[str] = mapped_column(String(64))
    settings: Mapped[str] = mapped_column(String(64))
    computed_at: Mapped[datetime] = mapped_column(default=utcnow)


class PositionEvaluation(Base):
    """Cached engine result for one position, per engine and search settings.

    The position is stored as EPD (FEN without move counters), so transpositions share a row.
    """

    __tablename__ = "position_evaluations"
    __table_args__ = (UniqueConstraint("epd", "engine", "settings"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    epd: Mapped[str] = mapped_column(String(100))
    # Engine name and version as reported over UCI, e.g. "Stockfish 19".
    engine: Mapped[str] = mapped_column(String(64))
    # Search settings, e.g. "depth=18;multipv=2" (EngineSettings.key()).
    settings: Mapped[str] = mapped_column(String(64))
    depth: Mapped[int]
    # Best line's score from White's point of view: exactly one of cp or mate.
    cp: Mapped[int | None]
    mate: Mapped[int | None]
    # MultiPV lines: [{"rank": 1, "cp": 30, "pv": ["e2e4", ...]}, ...] (cp or mate per line).
    lines: Mapped[list] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(default=utcnow)


class GameAnalysis(Base):
    """Analysis job and result for one game (at most one per game).

    The finished analysis is stored as JSON in contract form (GameAnalysis without gameId),
    so the API returns it unchanged.
    """

    __tablename__ = "game_analyses"

    game_id: Mapped[str] = mapped_column(
        ForeignKey("games.id", ondelete="CASCADE"), primary_key=True
    )
    status: Mapped[str] = mapped_column(_enum(JOB_STATUSES, "job_status"), default="queued")
    plies_total: Mapped[int | None]
    plies_done: Mapped[int | None]
    error: Mapped[str | None] = mapped_column(Text)
    result: Mapped[dict | None] = mapped_column(JSON)
    requested_at: Mapped[datetime] = mapped_column(default=utcnow)
    finished_at: Mapped[datetime | None]
    # When own-game puzzles were taken from this analysis (puzzles/own.py); None = not yet.
    puzzles_extracted_at: Mapped[datetime | None]

    game: Mapped[Game] = relationship(back_populates="analysis")


class Puzzle(Base):
    """A tactics puzzle. Lichess puzzles come from their CSV database (CC0).

    `fen` is the position BEFORE the opponent's move; `moves` holds the opponent's move first,
    then the solution, as space-separated UCI.
    """

    __tablename__ = "puzzles"
    __table_args__ = (Index("ix_puzzles_rating", "rating"),)

    # Public id, e.g. "lichess-00008": source plus the source's own id.
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    source: Mapped[str] = mapped_column(_enum(PUZZLE_SOURCES, "puzzle_source"))
    fen: Mapped[str] = mapped_column(String(100))
    moves: Mapped[str] = mapped_column(Text)
    rating: Mapped[int]
    rating_deviation: Mapped[int | None]
    popularity: Mapped[int | None]
    plays: Mapped[int | None]
    game_url: Mapped[str | None] = mapped_column(String(255))
    # Space-separated, e.g. "crushing hangingPiece middlegame"; puzzle_themes indexes them.
    themes: Mapped[str] = mapped_column(Text)
    # Space-separated opening tags from Lichess, e.g. "Sicilian_Defense Sicilian_Defense_Najdorf".
    opening_tags: Mapped[str | None] = mapped_column(Text)


class PuzzleTheme(Base):
    """Theme index: one row per theme and puzzle, so puzzles can be picked by theme.

    Without rowid and with the theme first in the key, the table is its own index: the full
    Lichess database has about 30 million rows here, so a second index would double the size.
    """

    __tablename__ = "puzzle_themes"
    __table_args__ = {"sqlite_with_rowid": False}

    theme: Mapped[str] = mapped_column(String(64), primary_key=True)
    puzzle_id: Mapped[str] = mapped_column(
        ForeignKey("puzzles.id", ondelete="CASCADE"), primary_key=True
    )


# Picking by source (GET /api/puzzles/next?source=...) walks this index instead of all puzzles.
Index("ix_puzzles_source_rating", Puzzle.source, Puzzle.rating)


class PuzzleRatingState(Base):
    """The local player's puzzle rating (Glicko-2). One row; created at the first rated try."""

    __tablename__ = "puzzle_rating"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    rating: Mapped[float]
    deviation: Mapped[float]
    volatility: Mapped[float]
    updated_at: Mapped[datetime] = mapped_column(default=utcnow, onupdate=utcnow)


class PuzzleAttempt(Base):
    """The first finished try of a puzzle; only this one changes the rating."""

    __tablename__ = "puzzle_attempts"

    puzzle_id: Mapped[str] = mapped_column(
        ForeignKey("puzzles.id", ondelete="CASCADE"), primary_key=True
    )
    solved: Mapped[bool]
    rating_before: Mapped[float]
    rating_after: Mapped[float]
    deviation_after: Mapped[float]
    finished_at: Mapped[datetime] = mapped_column(default=utcnow)


class PuzzleHistoryEntry(Base):
    """One finished puzzle: solved (possibly after misses or hints) or given up.

    Unlike puzzle_attempts (first finished try only, for the rating) every finish is kept.
    hints_used, misses and seconds come from the client and are unknown (NULL) for entries
    copied from puzzle_attempts by migration 0009.
    """

    __tablename__ = "puzzle_history"
    __table_args__ = (Index("ix_puzzle_history_puzzle_id", "puzzle_id"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    puzzle_id: Mapped[str] = mapped_column(ForeignKey("puzzles.id", ondelete="CASCADE"))
    finished_at: Mapped[datetime] = mapped_column(default=utcnow)
    solved: Mapped[bool]
    gave_up: Mapped[bool]
    first_try: Mapped[bool]
    hints_used: Mapped[int | None]
    misses: Mapped[int | None]
    seconds: Mapped[int | None]
    # Puzzle rating after this puzzle, if it changed the rating.
    rating_after: Mapped[float | None]


class PuzzleReview(Base):
    """Spaced-repetition state of an own-game puzzle (Leitner boxes, see puzzles/review.py).

    Created together with the puzzle, due at once. Every finished try moves it to another box.
    """

    __tablename__ = "puzzle_reviews"
    __table_args__ = (Index("ix_puzzle_reviews_due_at", "due_at"),)

    puzzle_id: Mapped[str] = mapped_column(
        ForeignKey("puzzles.id", ondelete="CASCADE"), primary_key=True
    )
    box: Mapped[int] = mapped_column(default=0)
    due_at: Mapped[datetime] = mapped_column(default=utcnow)
    reviews: Mapped[int] = mapped_column(default=0)
    lapses: Mapped[int] = mapped_column(default=0)
    last_reviewed_at: Mapped[datetime | None]
    last_solved: Mapped[bool | None]


class Explanation(Base):
    """A language-model explanation of one move, checked against the engine lines
    (explain/service.py). Stored per provider and model, so it is never paid for twice."""

    __tablename__ = "explanations"

    game_id: Mapped[str] = mapped_column(
        ForeignKey("games.id", ondelete="CASCADE"), primary_key=True
    )
    ply: Mapped[int] = mapped_column(primary_key=True)
    provider: Mapped[str] = mapped_column(String(32), primary_key=True)
    model: Mapped[str] = mapped_column(String(128), primary_key=True)
    text: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(default=utcnow)
