"""A tiny, deterministic UCI engine for tests, so they never need a real Stockfish.

Score = material balance from the side to move's point of view (pawn = 100). Line k plays
the k-th legal move (mating moves first, then UCI order), followed by the first reply in
UCI order.
Run it as: python tests/fake_uci.py
"""

import sys

import chess

VALUES = {chess.PAWN: 100, chess.KNIGHT: 300, chess.BISHOP: 300, chess.ROOK: 500, chess.QUEEN: 900}


def material(board: chess.Board) -> int:
    score = 0
    for piece_type, value in VALUES.items():
        score += value * len(board.pieces(piece_type, board.turn))
        score -= value * len(board.pieces(piece_type, not board.turn))
    return score


def search(board: chess.Board, depth: int, multipv: int) -> list[str]:
    def order(move: chess.Move) -> tuple[bool, str]:
        board.push(move)
        mates = board.is_checkmate()
        board.pop()
        return (not mates, move.uci())

    moves = sorted(board.legal_moves, key=order)[:multipv]
    lines = []
    for rank, move in enumerate(moves, start=1):
        board.push(move)
        replies = sorted(board.legal_moves, key=lambda reply: reply.uci())
        if board.is_checkmate():
            score = "mate 1"
        else:
            score = f"cp {-material(board)}"
        pv = [move.uci()] + ([replies[0].uci()] if replies else [])
        board.pop()
        lines.append(f"info depth {depth} multipv {rank} score {score} pv {' '.join(pv)}")
    lines.append(f"bestmove {moves[0].uci()}")
    return lines


def main() -> None:
    board = chess.Board()
    multipv = 1
    for raw in sys.stdin:
        parts = raw.split()
        if not parts:
            continue
        command = parts[0]
        if command == "uci":
            print("id name FakeFish 1")
            print("option name MultiPV type spin default 1 min 1 max 500")
            print("option name Threads type spin default 1 min 1 max 1024")
            print("option name Hash type spin default 16 min 1 max 33554432")
            print("option name UCI_LimitStrength type check default false")
            print("option name UCI_Elo type spin default 1320 min 1320 max 3190")
            print("uciok")
        elif command == "isready":
            print("readyok")
        elif command == "setoption" and parts[2] == "MultiPV":
            multipv = int(parts[4])
        elif command == "position":
            rest = parts[1:]
            if rest[0] == "startpos":
                board = chess.Board()
                rest = rest[1:]
            else:
                end = rest.index("moves") if "moves" in rest else len(rest)
                board = chess.Board(" ".join(rest[1:end]))
                rest = rest[end:]
            for move in rest[1:]:
                board.push_uci(move)
        elif command == "go":
            depth = int(parts[parts.index("depth") + 1]) if "depth" in parts else 1
            print("\n".join(search(board, depth, multipv)))
        elif command == "quit":
            break
        sys.stdout.flush()


if __name__ == "__main__":
    main()
