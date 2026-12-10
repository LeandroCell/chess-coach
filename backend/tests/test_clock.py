from analysis.clock import TimeTroubleSummary, clock_moves, summarize, threshold


def test_threshold():
    assert threshold("600") == 60
    assert threshold("60") == 10
    assert threshold("180+10") == 20
    assert threshold("1/86400") is None


def test_marks_moves_started_below_the_threshold():
    # 60 s base, threshold 10 s. Clocks after plies 1..6.
    clocks = [58.0, 55.0, 12.0, 40.0, 8.0, 30.0]
    moves = clock_moves("60", clocks, [2, 5, 46, 15, 4, 10])
    assert [m.clock_before for m in moves] == [60, 60, 58, 55, 12, 40]
    assert [m.in_time_trouble for m in moves] == [False] * 6
    later = clock_moves("60", clocks + [5.0], [2, 5, 46, 15, 4, 10, 3])
    assert later[-1].clock_before == 8 and later[-1].in_time_trouble


def test_daily_games_have_no_time_trouble():
    moves = clock_moves("1/86400", [None, None], [None, None])
    assert not any(m.in_time_trouble for m in moves)


def test_summarize_counts_errors_per_side():
    clocks = [50.0, 50.0, 9.0, 50.0, 5.0, 50.0, 4.0]
    moves = clock_moves("60", clocks, [None] * 7)
    # White's plies 5 and 7 start below 10 s.
    classes = [None, "blunder", None, None, "mistake", None, None]
    assert summarize(moves, classes, white=True) == TimeTroubleSummary(
        moves=2, errors=1, errors_otherwise=0, moves_otherwise=2
    )
    assert summarize(moves, classes, white=False) == TimeTroubleSummary(
        moves=0, errors=0, errors_otherwise=1, moves_otherwise=3
    )
