"""Import the Lichess puzzle database (CSV, CC0) into the puzzles tables.

The CSV is downloaded by scripts/download-puzzles.sh into data/puzzles/ (repository root).
Header (checked 2026-12-09, see the script):
PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags[,DailyDate]

Run from backend/:
    python -m puzzles.lichess [path/to/lichess_db_puzzle.csv] [--limit N]

Importing again skips puzzles that are already stored, so an interrupted import can resume.
"""

import argparse
import csv
import sys
from collections.abc import Iterable, Iterator
from dataclasses import dataclass
from itertools import islice
from pathlib import Path
from typing import TextIO

from sqlalchemy import Engine, func, insert, select
from sqlalchemy.dialects.sqlite import insert as sqlite_insert

from db.models import Puzzle, PuzzleTheme

DEFAULT_CSV = Path(__file__).resolve().parents[2] / "data" / "puzzles" / "lichess_db_puzzle.csv"
REQUIRED_COLUMNS = ["PuzzleId", "FEN", "Moves", "Rating", "Themes"]
BATCH_SIZE = 5000


@dataclass(frozen=True)
class LichessPuzzle:
    id: str
    fen: str
    moves: list[str]  # opponent's move first, then the solution
    rating: int
    rating_deviation: int | None
    popularity: int | None
    plays: int | None
    themes: list[str]
    game_url: str | None
    opening_tags: str | None


def _int(value: str | None) -> int | None:
    return int(value) if value not in (None, "") else None


def parse_row(row: dict[str, str]) -> LichessPuzzle | None:
    """One CSV row; None for rows that cannot be a puzzle (too few moves, missing fields)."""
    moves = (row.get("Moves") or "").split()
    if len(moves) < 2 or not row.get("PuzzleId") or not row.get("FEN") or not row.get("Rating"):
        return None
    return LichessPuzzle(
        id=row["PuzzleId"],
        fen=row["FEN"],
        moves=moves,
        rating=int(row["Rating"]),
        rating_deviation=_int(row.get("RatingDeviation")),
        popularity=_int(row.get("Popularity")),
        plays=_int(row.get("NbPlays")),
        themes=(row.get("Themes") or "").split(),
        game_url=row.get("GameUrl") or None,
        opening_tags=row.get("OpeningTags") or None,
    )


def read_csv(file: TextIO) -> Iterator[LichessPuzzle]:
    reader = csv.DictReader(file)
    missing = [name for name in REQUIRED_COLUMNS if name not in (reader.fieldnames or [])]
    if missing:
        raise ValueError(f"not a Lichess puzzle CSV, missing columns: {', '.join(missing)}")
    for row in reader:
        puzzle = parse_row(row)
        if puzzle is not None:
            yield puzzle


def _batches(items: Iterable[LichessPuzzle], size: int) -> Iterator[list[LichessPuzzle]]:
    iterator = iter(items)
    while batch := list(islice(iterator, size)):
        yield batch


def store_puzzles(engine: Engine, puzzles: Iterable[LichessPuzzle], batch_size=BATCH_SIZE) -> int:
    """Insert puzzles and their themes in batches; existing ids are skipped.

    Returns the number of new puzzles. Uses Core inserts (not ORM objects), because the full
    database has millions of rows.
    """
    added = 0
    for batch in _batches(puzzles, batch_size):
        ids = [puzzle.id for puzzle in batch]
        with engine.begin() as connection:
            known = set(
                connection.scalars(
                    select(Puzzle.id).where(Puzzle.id.in_([f"lichess-{i}" for i in ids]))
                )
            )
            new = [p for p in batch if f"lichess-{p.id}" not in known]
            if not new:
                continue
            connection.execute(
                insert(Puzzle),
                [
                    {
                        "id": f"lichess-{p.id}",
                        "source": "lichess",
                        "fen": p.fen,
                        "moves": " ".join(p.moves),
                        "rating": p.rating,
                        "rating_deviation": p.rating_deviation,
                        "popularity": p.popularity,
                        "plays": p.plays,
                        "game_url": p.game_url,
                        "opening_tags": p.opening_tags,
                    }
                    for p in new
                ],
            )
            themes = [
                {"puzzle_id": f"lichess-{p.id}", "theme": theme}
                for p in new
                for theme in dict.fromkeys(p.themes)  # unique, order kept
            ]
            if themes:
                connection.execute(sqlite_insert(PuzzleTheme).on_conflict_do_nothing(), themes)
            added += len(new)
    return added


def theme_counts(engine: Engine) -> dict[str, int]:
    """Theme index overview: number of puzzles per theme, most common first."""
    with engine.connect() as connection:
        rows = connection.execute(
            select(PuzzleTheme.theme, func.count())
            .group_by(PuzzleTheme.theme)
            .order_by(func.count().desc(), PuzzleTheme.theme)
        )
        return {theme: count for theme, count in rows}


def main(argv: list[str] | None = None) -> int:
    from api.main import load_env_file, migrate
    from db.session import database_url, make_engine

    parser = argparse.ArgumentParser(description="Import the Lichess puzzle CSV.")
    parser.add_argument("csv", nargs="?", type=Path, default=DEFAULT_CSV)
    parser.add_argument("--limit", type=int, help="import at most this many rows (for testing)")
    args = parser.parse_args(argv)

    if not args.csv.is_file():
        print(f"CSV not found: {args.csv} (run scripts/download-puzzles.sh)", file=sys.stderr)
        return 1
    load_env_file()
    url = database_url()
    migrate(url)
    engine = make_engine(url)
    with args.csv.open(encoding="utf-8", newline="") as file:
        puzzles = read_csv(file)
        if args.limit:
            puzzles = islice(puzzles, args.limit)
        added = store_puzzles(engine, puzzles)
    print(f"{added} new puzzles imported, {len(theme_counts(engine))} themes in the index")
    engine.dispose()
    return 0


if __name__ == "__main__":
    sys.exit(main())
