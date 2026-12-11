import pytest

from analysis.quality import classify_moves, counts, is_sacrifice, win_percent_of

START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"


def move(uci, loss, *, color="white", win=50.0, best=None, lines=None):
    return {
        "uci": uci,
        "color": color,
        "winPercent": win,
        "winPercentLoss": loss,
        "bestMove": {"uci": best or uci, "san": ""},
        "lines": lines or [{"rank": 1, "eval": {"cp": 0}, "pv": [best or uci]}],
    }


def one(m, fen=START, book=None):
    return classify_moves({"initialFen": fen, "moves": [m]}, book)[0]


@pytest.mark.parametrize(
    ("loss", "quality"),
    [
        (0.0, "best"),
        (1.5, "excellent"),
        (4.0, "good"),
        (7.0, "inaccuracy"),
        (15.0, "mistake"),
        (25.0, "blunder"),
    ],
)
def test_thresholds(loss, quality):
    best = "e2e4" if loss == 0 else "d2d4"
    assert one(move("e2e4", loss, best=best, win=50 - loss)) == quality


def test_miss_after_an_opponent_error():
    moves = [
        move("e2e4", 0.0),
        move("e7e5", 30.0, color="black", win=80.0),  # Black gives a lot away
        move("a2a3", 12.0, win=68.0, best="d1h5"),  # White does not punish it
    ]
    assert classify_moves({"initialFen": START, "moves": moves}) == ["best", "blunder", "miss"]


def test_great_is_the_only_good_move():
    lines = [
        {"rank": 1, "eval": {"cp": 50}, "pv": ["e2e4"]},
        {"rank": 2, "eval": {"cp": -300}, "pv": ["d2d4"]},
    ]
    assert one(move("e2e4", 0.0, win=54.0, lines=lines)) == "great"


def test_brilliant_needs_a_sacrifice():
    # White gives the queen on h7 for a mating attack: Qxh7+ Kxh7, Rh3+ ...
    fen = "r1b2rk1/pp3ppp/8/8/8/7R/PP3PPP/4Q1K1 w - - 0 1"
    assert is_sacrifice(fen, ["e1e8", "f8e8", "h3h7"], "white")
    assert not is_sacrifice(START, ["e2e4", "e7e5", "g1f3", "b8c6"], "white")
    lines = [{"rank": 1, "eval": {"cp": 400}, "pv": ["e1e8", "f8e8", "h3h7", "g8h7"]}]
    assert one(move("e1e8", 0.0, win=70.0, lines=lines), fen=fen) == "brilliant"


def test_book_moves_until_the_first_unknown_position():
    moves = [move("e2e4", 0.0), move("e7e5", 1.0, color="black"), move("g1f3", 0.0)]
    known = {
        "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -",
        "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -",
    }
    qualities = classify_moves(
        {"initialFen": START, "moves": moves}, lambda board: board.epd() in known
    )
    assert qualities == ["book", "book", "best"]


def test_counts_and_win_percent():
    moves = [
        move("e2e4", 0.0) | {"quality": "best"},
        move("e7e5", 0.0, color="black") | {"quality": "book"},
    ]
    result = counts(moves)
    assert result["white"]["best"] == 1 and result["black"]["book"] == 1
    assert sum(result["white"].values()) == 1
    assert win_percent_of({"cp": 0}) == 50
    assert win_percent_of({"mate": 3}) == win_percent_of({"cp": 5000}) > 97
