"""Opening names from the Lichess opening list (issue #73).

Source: https://github.com/lichess-org/chess-openings (CC0, checked 2026-12-11), files
a.tsv ... e.tsv with the columns eco, name, pgn (about 3,500 named lines). Downloaded by
scripts/download-openings.sh into backend/data/openings/ (CHESS_COACH_OPENINGS_DIR).

A game gets the name of the deepest position of the game that ends a named line. Positions
are compared as EPD (no move counters), so transpositions find the same name.
"""

import csv
import os
from dataclasses import dataclass
from pathlib import Path

import chess

DEFAULT_DIR = Path(__file__).resolve().parents[1] / "data" / "openings"
# Named lines are at most about 20 plies long; deeper positions are not looked up.
MAX_PLIES = 40


@dataclass(frozen=True)
class BookOpening:
    eco: str
    name: str
    line: tuple[str, ...]  # UCI moves from the start position

    @property
    def family(self) -> str:
        return self.name.split(":", 1)[0].strip()

    @property
    def variation(self) -> str | None:
        parts = self.name.split(":", 1)
        return parts[1].strip() if len(parts) == 2 else None


class OpeningBook:
    def __init__(self, openings: list[BookOpening]):
        self.by_position: dict[str, BookOpening] = {}
        self.positions: set[str] = set()  # every position on a named line (book moves)
        for opening in openings:
            board = chess.Board()
            self.positions.add(board.epd())
            for uci in opening.line:
                board.push_uci(uci)
                self.positions.add(board.epd())
            # The shortest line wins when two lines reach the same position.
            known = self.by_position.get(board.epd())
            if known is None or len(opening.line) < len(known.line):
                self.by_position[board.epd()] = opening

    def __len__(self) -> int:
        return len(self.by_position)

    def classify(self, initial_fen: str, moves: list[str]) -> BookOpening | None:
        """The opening of a game (UCI moves) or None if no position is in the book."""
        board = chess.Board(initial_fen)
        found = self.by_position.get(board.epd())
        for uci in moves[:MAX_PLIES]:
            board.push_uci(uci)
            found = self.by_position.get(board.epd(), found)
        return found

    def in_book(self, board: chess.Board) -> bool:
        return board.epd() in self.positions


def read_tsv(path: Path) -> list[BookOpening]:
    openings = []
    with path.open(encoding="utf-8", newline="") as handle:
        for row in csv.DictReader(handle, delimiter="\t"):
            board = chess.Board()
            line = []
            for token in row["pgn"].split():
                if token.endswith("."):
                    continue
                move = board.push_san(token)
                line.append(move.uci())
            openings.append(BookOpening(eco=row["eco"], name=row["name"], line=tuple(line)))
    return openings


def openings_dir() -> Path:
    value = os.environ.get("CHESS_COACH_OPENINGS_DIR", "").strip()
    return Path(value) if value else DEFAULT_DIR


_loaded: dict[Path, OpeningBook] = {}


def load_book() -> OpeningBook | None:
    """The opening book, loaded once per folder; None while the TSV files are not
    downloaded. A missing list is looked up again on the next call, so a download is used
    without restarting the backend (issue #106)."""
    directory = openings_dir()
    if directory not in _loaded:
        files = sorted(directory.glob("*.tsv")) if directory.is_dir() else []
        if not files:
            return None
        _loaded[directory] = OpeningBook([o for path in files for o in read_tsv(path)])
    return _loaded[directory]
