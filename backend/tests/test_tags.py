from analysis.tags import add_tags

# White to move; Ra1-a8 is mate on the back rank.
MATE_FEN = "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1"


def move(ply, uci, classification="none", pv=None, clock=None, color="white"):
    return {
        "ply": ply,
        "color": color,
        "uci": uci,
        "classification": classification,
        "clockSeconds": clock,
        "timeSpentSeconds": None,
        "lines": [{"rank": 1, "eval": {"cp": 0}, "pv": pv or [uci]}],
        "winPercent": 50.0,
        "winPercentLoss": 0.0,
        "bestMove": {"uci": uci, "san": ""},
    }


def report(fen, moves, critical=()):
    return {"initialFen": fen, "moves": moves, "criticalMoments": list(critical)}


def test_missed_mate_is_tagged_on_the_error_only():
    blunder = move(1, "g1f1", "blunder", pv=["a1a8"], clock=50.0)
    reply = move(2, "g8f8", clock=50.0, color="black")
    moment = {"ply": 1, "color": "white", "classification": "blunder"}

    tagged = add_tags(report(MATE_FEN, [blunder, reply], [moment]), "60")

    assert tagged["moves"][0]["missedMotifs"] == ["backRankMate", "mate", "mateIn1"]
    assert tagged["moves"][1]["missedMotifs"] == []
    assert tagged["criticalMoments"][0]["missedMotifs"] == ["backRankMate", "mate", "mateIn1"]
    assert "missedMotifs" not in blunder  # the input is not changed


def test_no_clocks_means_no_time_trouble_summary():
    tagged = add_tags(report(MATE_FEN, [move(1, "g1f1")]), "60")
    assert tagged["timeTrouble"] is None
    assert tagged["moves"][0]["inTimeTrouble"] is False


def test_daily_games_have_no_time_trouble_summary():
    tagged = add_tags(report(MATE_FEN, [move(1, "g1f1", clock=80000.0)]), "1/86400")
    assert tagged["timeTrouble"] is None


def test_counts_sides_when_black_moves_first():
    fen = "6k1/5ppp/8/8/8/8/8/R5K1 b - - 0 1"
    moves = [
        move(1, "g8f8", "mistake", clock=50.0, color="black"),
        move(2, "g1f1", clock=50.0),
    ]
    tagged = add_tags(report(fen, moves), "60")
    assert tagged["timeTrouble"]["black"]["errorsOtherwise"] == 1
    assert tagged["timeTrouble"]["white"]["errorsOtherwise"] == 0


def test_only_the_start_of_a_long_line_counts():
    # The promotion comes on the 9th ply of the line: too deep to count as the missed tactic.
    fen = "7k/P7/8/8/8/8/8/K7 w - - 0 1"
    pv = ["a1b1", "h8g8", "b1c1", "g8h8", "c1d1", "h8g8", "d1e1", "g8h8", "a7a8q"]
    blunder = move(1, "a1a2", "blunder", pv=pv)
    assert add_tags(report(fen, [blunder]), "60")["moves"][0]["missedMotifs"] == []


def test_castling_is_no_missed_motif():
    fen = "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1"
    blunder = move(1, "a1a2", "blunder", pv=["e1g1"])
    assert add_tags(report(fen, [blunder]), "60")["moves"][0]["missedMotifs"] == []


def test_book_moves_come_once_the_opening_list_is_downloaded(monkeypatch, tmp_path):
    from pathlib import Path
    from types import SimpleNamespace

    from analysis.tags import current_report, needs_tags

    start = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
    opening = report(start, [move(1, "d2d4"), move(2, "d7d5", color="black")])
    folder = tmp_path / "openings"
    folder.mkdir()
    monkeypatch.setenv("CHESS_COACH_OPENINGS_DIR", str(folder))

    analysis = SimpleNamespace(result=add_tags(opening, "300"))  # no list yet
    assert analysis.result["moves"][0]["quality"] != "book"
    assert not needs_tags(analysis.result)

    mini = Path(__file__).with_name("openings") / "mini.tsv"
    (folder / "a.tsv").write_text(mini.read_text(encoding="utf-8"), encoding="utf-8")
    assert needs_tags(analysis.result)  # the list is seen without a restart

    tagged = current_report(analysis, "300")
    assert tagged is analysis.result
    assert [m["quality"] for m in tagged["moves"]] == ["book", "book"]
    assert not needs_tags(tagged)
