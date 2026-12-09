import json
from pathlib import Path

import pytest

from importer.pgn import PgnError, parse_pgn, parse_time_control

FIXTURES = Path(__file__).resolve().parents[2] / "contracts" / "fixtures"


def test_moves_match_contract_fixture():
    expected = json.loads((FIXTURES / "game-0001-detail.json").read_text(encoding="utf-8"))

    parsed = parse_pgn((FIXTURES / "game-0001.pgn").read_text(encoding="utf-8"))

    moves = [
        {
            "ply": m.ply,
            "moveNumber": m.move_number,
            "color": m.color,
            "san": m.san,
            "uci": m.uci,
            "fenAfter": m.fen_after,
            "clockSeconds": m.clock_seconds,
            "timeSpentSeconds": m.time_spent_seconds,
        }
        for m in parsed.moves
    ]
    assert moves == expected["moves"]
    assert parsed.initial_fen == expected["initialFen"]
    assert parsed.headers["ECO"] == "C50"


def test_increment_counts_as_thinking_time():
    pgn = (
        '[TimeControl "180+2"]\n\n'
        "1. e4 {[%clk 0:03:01]} 1... e5 {[%clk 0:02:55]} 2. Nf3 {[%clk 0:02:58]} *"
    )

    spent = [m.time_spent_seconds for m in parse_pgn(pgn).moves]

    # 180 - 181 + 2 = 1, 180 - 175 + 2 = 7, 181 - 178 + 2 = 5
    assert spent == [1.0, 7.0, 5.0]


def test_daily_game_has_no_time_spent():
    pgn = '[TimeControl "1/86400"]\n\n1. e4 {[%clk 23:59:00]} 1... e5 *'

    moves = parse_pgn(pgn).moves

    assert moves[0].clock_seconds == 86340
    assert [m.time_spent_seconds for m in moves] == [None, None]


def test_custom_start_position():
    fen = "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"
    pgn = f'[SetUp "1"]\n[FEN "{fen}"]\n\n1. e4 *'

    parsed = parse_pgn(pgn)

    assert parsed.initial_fen == fen
    assert parsed.moves[0].uci == "e2e4"


def test_illegal_move_is_rejected():
    with pytest.raises(PgnError):
        parse_pgn("1. e5 *")


@pytest.mark.parametrize(
    ("value", "expected"),
    [("300", (300.0, 0.0)), ("180+2", (180.0, 2.0)), ("1/86400", None), ("-", None)],
)
def test_parse_time_control(value, expected):
    assert parse_time_control(value) == expected
