"""Matches of our own engine (engine/) against Stockfish at limited strength, with an Elo
estimate. Run by .github/workflows/engine-match.yml; locally:

    python scripts/engine-match.py --own engine/target/release/chess-coach-engine \
        --stockfish engines/stockfish/... --levels 1320 1600 --pairs 5

Each level plays every opening of OPENINGS twice, once with each colour, so neither side
profits from a good line. Stockfish limits itself via UCI_LimitStrength/UCI_Elo; our engine
plays at full strength with the same clock. Needs python-chess (`pip install chess`).

The estimate is rough: Stockfish's UCI_Elo scale is its own calibration (see Stockfish's
source), not Chess.com or FIDE Elo, and a few dozen games leave an error of 100 Elo and
more.
"""

import argparse
import math
import sys
import time
from dataclasses import dataclass, field
from pathlib import Path

import chess
import chess.engine
import chess.pgn

# Short, common openings (UCI), both sides playable; picked by hand, no book file needed.
OPENINGS = [
    "e2e4 e7e5 g1f3 b8c6",
    "e2e4 c7c5 g1f3 d7d6",
    "e2e4 e7e6 d2d4 d7d5",
    "e2e4 c7c6 d2d4 d7d5",
    "e2e4 e7e5 f1c4 g8f6",
    "d2d4 d7d5 c2c4 e7e6",
    "d2d4 g8f6 c2c4 g7g6",
    "d2d4 g8f6 c2c4 e7e6",
    "c2c4 e7e5 b1c3 g8f6",
    "g1f3 d7d5 g2g3 g8f6",
]
MAX_PLIES = 400  # longer games are scored as draws


@dataclass
class Level:
    elo: int
    wins: int = 0
    draws: int = 0
    losses: int = 0
    notes: list[str] = field(default_factory=list)

    @property
    def games(self) -> int:
        return self.wins + self.draws + self.losses

    @property
    def score(self) -> float:
        return self.wins + self.draws / 2


def parse_tc(text: str) -> tuple[float, float]:
    base, _, inc = text.partition("+")
    return float(base), float(inc or 0)


def play_game(
    own: chess.engine.SimpleEngine,
    stockfish: chess.engine.SimpleEngine,
    opening: str,
    own_white: bool,
    tc: tuple[float, float],
    own_depth: int | None = None,
) -> tuple[chess.pgn.Game, str]:
    """One game; returns the PGN and the result from White's side."""
    board = chess.Board()
    for uci in opening.split():
        board.push_uci(uci)
    clocks = {chess.WHITE: tc[0], chess.BLACK: tc[0]}
    players = {chess.WHITE: own if own_white else stockfish}
    players[chess.BLACK] = stockfish if own_white else own
    game_id = object()  # new id = python-chess sends ucinewgame
    result, reason = None, ""
    while result is None:
        if board.is_game_over(claim_draw=True):
            result = board.result(claim_draw=True)
            outcome = board.outcome(claim_draw=True)
            reason = outcome.termination.name.lower() if outcome else ""
            break
        if board.ply() >= MAX_PLIES:
            result, reason = "1/2-1/2", "move limit"
            break
        side = board.turn
        limit = chess.engine.Limit(
            white_clock=clocks[chess.WHITE],
            black_clock=clocks[chess.BLACK],
            white_inc=tc[1],
            black_inc=tc[1],
            depth=own_depth if players[side] is own else None,
        )
        start = time.monotonic()
        try:
            move = players[side].play(board, limit, game=game_id).move
        except (chess.engine.EngineError, chess.IllegalMoveError) as error:
            move, reason = None, f"engine error: {error}"
        clocks[side] -= time.monotonic() - start
        if move is None or move not in board.legal_moves:
            result = "0-1" if side == chess.WHITE else "1-0"
            reason = reason or f"illegal or no move {move}"
            break
        if clocks[side] < 0:
            result = "0-1" if side == chess.WHITE else "1-0"
            reason = "time forfeit"
            break
        clocks[side] += tc[1]
        board.push(move)

    pgn = chess.pgn.Game.from_board(board)
    pgn.headers["Result"] = result
    pgn.headers["Termination"] = reason
    pgn.headers["Opening"] = opening
    return pgn, result


def expected(own_elo: float, level: int) -> float:
    return 1 / (1 + 10 ** ((level - own_elo) / 400))


def estimate(levels: list[Level]) -> float | None:
    """Maximum-likelihood Elo over all levels (grid search, 0..3500)."""
    if not any(level.games for level in levels):
        return None

    def log_likelihood(elo: float) -> float:
        total = 0.0
        for level in levels:
            p = min(max(expected(elo, level.elo), 1e-9), 1 - 1e-9)
            total += level.score * math.log(p) + (level.games - level.score) * math.log(1 - p)
        return total

    return max(range(0, 3501, 5), key=log_likelihood)


def level_diff(level: Level) -> float:
    """Elo difference from one level's score (clamped so 0 % and 100 % stay finite)."""
    n = level.games
    p = min(max(level.score / n, 0.5 / n), 1 - 0.5 / n)
    return -400 * math.log10(1 / p - 1)


def summary(
    levels: list[Level],
    tc: str,
    openings: int,
    own_name: str,
    stockfish_name: str,
    own_depth: int | None = None,
) -> str:
    rows = [
        f"## {own_name} gegen {stockfish_name}",
        "",
        f"Bedenkzeit {tc} s pro Partie, {openings} Eröffnungen pro Stufe mit beiden Farben"
        + (f", eigene Engine auf Tiefe {own_depth} begrenzt." if own_depth else "."),
        "",
        "| Stockfish UCI_Elo | Partien | S | R | N | Punkte | Elo-Schätzung |",
        "|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for level in levels:
        if not level.games:
            continue
        rows.append(
            f"| {level.elo} | {level.games} | {level.wins} | {level.draws} | {level.losses} "
            f"| {100 * level.score / level.games:.0f} % | {level.elo + level_diff(level):.0f} |"
        )
    played = [level for level in levels if level.games]
    overall = estimate(levels)
    if played and all(level.score == level.games for level in played):
        rows += ["", "**Alle Partien gewonnen: stärker als alle Stufen, höhere wählen.**"]
    elif played and all(level.score == 0 for level in played):
        rows += ["", "**Alle Partien verloren: schwächer als alle Stufen, niedrigere wählen.**"]
    elif overall is not None:
        rows += ["", f"**Gesamtschätzung: etwa {overall} (Stockfishs UCI_Elo-Skala)**"]
    notes = [note for level in levels for note in level.notes]
    if notes:
        rows += ["", "Auffälligkeiten:", *[f"- {note}" for note in notes]]
    return "\n".join(rows) + "\n"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--own", required=True, help="path to our engine")
    parser.add_argument("--stockfish", required=True, help="path to Stockfish")
    parser.add_argument("--levels", type=int, nargs="+", default=[1320, 1600, 1900])
    parser.add_argument("--pairs", type=int, default=len(OPENINGS), help="openings per level")
    parser.add_argument("--tc", default="10+0.1", help="seconds per game + increment")
    parser.add_argument("--own-depth", type=int, help="limit our engine to this search depth")
    parser.add_argument("--pgn", type=Path, default=Path("engine-match.pgn"))
    parser.add_argument("--summary", type=Path, help="also write the Markdown table here")
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")

    tc = parse_tc(args.tc)
    openings = (OPENINGS * (args.pairs // len(OPENINGS) + 1))[: args.pairs]
    levels = [Level(elo) for elo in args.levels]
    with (
        chess.engine.SimpleEngine.popen_uci(args.own) as own,
        chess.engine.SimpleEngine.popen_uci(args.stockfish) as stockfish,
        args.pgn.open("w", encoding="utf-8") as pgn_file,
    ):
        own_name = own.id.get("name", "own engine")
        stockfish_name = stockfish.id.get("name", "Stockfish")
        for level in levels:
            stockfish.configure({"UCI_LimitStrength": True, "UCI_Elo": level.elo})
            for opening in openings:
                for own_white in (True, False):
                    game, result = play_game(own, stockfish, opening, own_white, tc, args.own_depth)
                    opponent = f"{stockfish_name} (UCI_Elo {level.elo})"
                    game.headers["White"] = own_name if own_white else opponent
                    game.headers["Black"] = opponent if own_white else own_name
                    game.headers["Event"] = f"Engine match vs UCI_Elo {level.elo}"
                    print(game, file=pgn_file, end="\n\n")
                    own_points = {"1-0": 1.0, "0-1": 0.0}.get(result, 0.5)
                    if not own_white:
                        own_points = 1 - own_points
                    if own_points == 1:
                        level.wins += 1
                    elif own_points == 0:
                        level.losses += 1
                    else:
                        level.draws += 1
                    reason = game.headers["Termination"]
                    if reason.startswith(("engine error", "illegal", "time forfeit")):
                        side = "eigene Engine" if own_points == 0 else "Stockfish"
                        level.notes.append(f"{level.elo}, {opening}: {side} – {reason}")
                    print(
                        f"UCI_Elo {level.elo}: {opening} own={'white' if own_white else 'black'}"
                        f" {result} ({reason}) -> +{level.wins} ={level.draws} -{level.losses}",
                        flush=True,
                    )
    text = summary(levels, args.tc, len(openings), own_name, stockfish_name, args.own_depth)
    print(text)
    if args.summary:
        with args.summary.open("a", encoding="utf-8") as file:
            file.write(text)


if __name__ == "__main__":
    main()
