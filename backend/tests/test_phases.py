import chess

from analysis.phases import Division, divide, positions

# Game 1 from scalachess DividerTest (lichess.org/KrTnOvuD): middlegame 18-40, endgame 50-65.
GAME1 = (
    "e3 g6 d4 Bg7 Nf3 Nf6 Bd3 O-O O-O b6 c4 Bb7 Nbd2 d5 b3 Nbd7 Bb2 Re8 Qc2 dxc4 bxc4 c5 "
    "d5 e5 e4 h5 a4 Nf8 h3 Qd6 Nxe5 Rxe5 Nf3 N6d7 Nxe5 Bxe5 Bxe5 Nxe5 Be2 Bc8 f4 Ned7 e5 Qe7 "
    "Bf3 Rb8 Rae1 f5 d6 Qh4 e6 Nxe6 Rxe6 Nf6 Ree1 Qxf4 Bd5+ Nxd5 Rxf4 Nxf4 Qd2 g5 d7 Bb7 "
    "d8=Q+ Rxd8 Qxd8+ Kh7 Qc7+ Kh6 Qxb7 g4 Qc6+ Ng6 Re6 gxh3 Rxg6+ Kh7 Rh6+ Kg7 Qf6+ Kg8 Rh8#"
)
# Game 5 (lichess.org/PaaBKHRO): middlegame 19-26, no endgame expected before the end.
GAME5 = (
    "c4 e5 Nc3 f5 d3 Nf6 g3 Bb4 Bd2 O-O Bg2 c6 Nf3 d5 cxd5 Bxc3 Bxc3 e4 dxe4 Nxe4 dxc6 Nxc6 "
    "Qb3+ Kh8 Rd1 Qc7 O-O Nxc3 Qxc3 Be6 a3 Rac8 Nd4 Nxd4 Qxd4 b6 e4 fxe4 Bxe4 Rcd8 Qe3 Qe5 "
    "b4 Bc4 Rfe1 Qh5 Rxd8 Rxd8 Bf3 Qf5 Rd1 Rf8 Bg2 h6 Qd4 Qf6 Qxc4 Qxf2+ Kh1 Qb2 Qd3 h5 h4 Qf6 "
    "Rf1 Qe7 Rxf8+ Qxf8 Qf3 Qe7 Qxh5+ Kg8 Bd5+"
)


def boards(sans: str) -> list[chess.Board]:
    board = chess.Board()
    ucis = [board.push_san(san).uci() for san in sans.split()]
    return positions(chess.STARTING_FEN, ucis)


def test_divides_lichess_test_game_1():
    division = divide(boards(GAME1))
    assert 18 <= division.middle <= 40
    assert 50 <= division.end <= 65


def test_divides_lichess_test_game_5():
    division = divide(boards(GAME5))
    assert 19 <= division.middle <= 26


def test_start_position_alone_is_opening():
    assert divide([chess.Board()]) == Division(middle=None, end=None)


def test_phase_of_a_ply():
    division = Division(middle=20, end=60)
    assert [division.phase(p) for p in (1, 19, 20, 59, 60)] == [
        "opening",
        "opening",
        "middlegame",
        "middlegame",
        "endgame",
    ]
    assert Division(None, None).phase(80) == "opening"
