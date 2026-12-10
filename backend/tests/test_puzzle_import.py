import io

import pytest
from sqlalchemy import select

from db.models import Base, Puzzle, PuzzleTheme
from db.session import make_engine
from puzzles.lichess import main, read_csv, store_puzzles, theme_counts

HEADER = (
    "PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,"
    "OpeningTags,DailyDate"
)
# Rows in the format of the Lichess puzzle database (values made up, positions real).
ROWS = [
    "00008,r6k/pp2r2p/4Rp1Q/3p4/8/1N1P2R1/PqP2bPP/7K b - - 0 24,f2g3 e6e7 b2b1 b3c1 b1c1 h6c1,"
    "1913,75,94,6418,crushing hangingPiece long middlegame,https://lichess.org/787zsVup/black#47,,",
    "0000D,5rk1/1p3ppp/pq3b2/8/8/1P1Q1N2/P4PPP/3R2K1 w - - 2 27,d3d6 f8d8 d6d8 f6d8,"
    "1580,74,96,24918,advantage endgame short,https://lichess.org/F8M8OS71#53,,",
    "0009B,r2qr1k1/b1p2ppp/pp4n1/P1P1p3/4P1n1/B2P2Pb/3NBP1P/RN1QR1K1 b - - 1 16,"
    "b6c5 e2g4 h3g4 d1g4,1092,74,85,694,advantage middlegame short,"
    "https://lichess.org/4MWQCxQ6/black#31,Kings_Pawn_Game Kings_Pawn_Game_Leonardis_Variation,",
]


def csv_file(*rows: str) -> io.StringIO:
    return io.StringIO("\n".join([HEADER, *rows]) + "\n")


@pytest.fixture
def engine(tmp_path):
    engine = make_engine(f"sqlite:///{(tmp_path / 'puzzles.db').as_posix()}")
    Base.metadata.create_all(engine)
    yield engine
    engine.dispose()


def test_reads_lichess_rows():
    puzzles = list(read_csv(csv_file(*ROWS)))

    first = puzzles[0]
    assert len(puzzles) == 3
    assert first.id == "00008"
    assert first.moves[0] == "f2g3"  # the opponent's move comes first
    assert first.rating == 1913
    assert first.plays == 6418
    assert first.themes == ["crushing", "hangingPiece", "long", "middlegame"]
    assert first.opening_tags is None
    assert puzzles[2].opening_tags == "Kings_Pawn_Game Kings_Pawn_Game_Leonardis_Variation"


def test_skips_rows_that_cannot_be_puzzles():
    broken = "0000X,8/8/8/8/8/8/8/K6k w - - 0 1,a1a2,1500,75,90,10,short,,,"

    assert [p.id for p in read_csv(csv_file(ROWS[0], broken))] == ["00008"]


def test_rejects_other_csv_files():
    with pytest.raises(ValueError, match="missing columns"):
        list(read_csv(io.StringIO("a,b,c\n1,2,3\n")))


def test_stores_puzzles_with_theme_index(engine):
    assert store_puzzles(engine, read_csv(csv_file(*ROWS)), batch_size=2) == 3

    with engine.connect() as connection:
        puzzle = connection.execute(select(Puzzle).where(Puzzle.id == "lichess-00008")).one()
        middlegame = connection.scalars(
            select(PuzzleTheme.puzzle_id).where(PuzzleTheme.theme == "middlegame")
        ).all()
    assert puzzle.source == "lichess"
    assert puzzle.moves == "f2g3 e6e7 b2b1 b3c1 b1c1 h6c1"
    assert puzzle.game_url == "https://lichess.org/787zsVup/black#47"
    assert sorted(middlegame) == ["lichess-00008", "lichess-0009B"]
    assert theme_counts(engine) == {
        "advantage": 2,
        "middlegame": 2,
        "short": 2,
        "crushing": 1,
        "endgame": 1,
        "hangingPiece": 1,
        "long": 1,
    }


def test_importing_again_only_adds_new_puzzles(engine):
    store_puzzles(engine, read_csv(csv_file(*ROWS[:2])))

    assert store_puzzles(engine, read_csv(csv_file(*ROWS))) == 1
    assert sum(theme_counts(engine).values()) == 4 + 3 + 3


def test_command_line_import(tmp_path, monkeypatch, capsys):
    path = tmp_path / "puzzles.txt"
    path.write_text(csv_file(*ROWS).getvalue(), encoding="utf-8")
    monkeypatch.setenv("CHESS_COACH_DB_URL", f"sqlite:///{(tmp_path / 'cli.db').as_posix()}")

    assert main([str(path), "--limit", "2"]) == 0
    assert "2 new puzzles imported" in capsys.readouterr().out
    assert main([str(tmp_path / "missing.csv")]) == 1


def test_command_line_reads_the_compressed_download(tmp_path, monkeypatch, capsys):
    zstd = pytest.importorskip("compression.zstd")  # Python 3.14+
    path = tmp_path / "lichess_db_puzzle.csv.zst"
    with zstd.open(path, "wt", encoding="utf-8") as file:
        file.write(csv_file(*ROWS).getvalue())
    monkeypatch.setenv("CHESS_COACH_DB_URL", f"sqlite:///{(tmp_path / 'zst.db').as_posix()}")

    assert main([str(path)]) == 0
    assert "3 new puzzles imported" in capsys.readouterr().out
