"""A tiny stand-in for Lc0 with a Maia net, for tests.

Reports a policy like Lc0 with VerboseMoveStats: the first legal move in UCI order gets
70 %, the rest share 30 %. With a net rated 1900 loaded, the last legal move is the
favourite instead. Like real Lc0, a new WeightsFile only takes effect at "ucinewgame".
Run it as: python tests/fake_lc0.py
"""

import sys

import chess


def main() -> None:
    board = chess.Board()
    pending = loaded = ""
    for raw in sys.stdin:
        parts = raw.split()
        if not parts:
            continue
        command = parts[0]
        if command == "uci":
            print("id name FakeLc0 1")
            print("option name WeightsFile type string default <autodiscover>")
            print("option name VerboseMoveStats type check default false")
            print("uciok")
        elif command == "setoption" and parts[1:3] == ["name", "WeightsFile"]:
            pending = " ".join(parts[4:])
        elif command == "ucinewgame":
            loaded = pending
        elif command == "isready":
            print("readyok")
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
            moves = sorted(move.uci() for move in board.legal_moves)
            if "maia-1900" in loaded:
                moves.reverse()
            rest = 30.0 / max(len(moves) - 1, 1)
            for index, move in enumerate(reversed(moves)):
                p = 70.0 if index == len(moves) - 1 else rest
                print(f"info string {move:<5} (123 ) N:       0 (+ 0) (P: {p:5.2f}%) (Q:  0.1)")
            print("info string node  (  20) N:       1 (+ 0) (P:  0.00%) (Q:  0.04)")
            print(f"info depth 1 seldepth 1 nodes 1 score cp 10 pv {moves[0]}")
            print(f"bestmove {moves[0]}")
        elif command == "quit":
            break
        sys.stdout.flush()


if __name__ == "__main__":
    main()
