"""Contract v2 tags for an analysis report: game phase, time trouble and missed motifs.

Everything here is derived from the report itself (moves, clocks, classifications and the
engine lines) plus the game's time control, so reports stored before v2 can be tagged
later without running the engine again.
"""

from analysis.clock import clock_moves, summarize, threshold
from analysis.motifs import motifs_uci
from analysis.phases import divide, positions
from analysis.quality import classify_moves, counts
from openings.book import load_book

ERRORS = ("inaccuracy", "mistake", "blunder")

# Raise when the derived fields change, so stored reports are tagged again on read. The
# opening list is part of the version: reports tagged before it was downloaded get their
# book moves once it is there (issue #106).
TAGS_VERSION = 3


# Engine lines are long; only their start is the tactic. A forced mate counts in full.
MAX_PLIES = 7
MAX_MATE_PLIES = 9
# Puzzle themes that describe a move, not a tactic someone could miss.
NOT_MISSED = {"castling"}


def _missed_motifs(fen_before: str, move: dict) -> list[str]:
    if move["classification"] not in ERRORS or not move["lines"]:
        return []
    best = move["lines"][0]
    pv = best["pv"]
    mate = best.get("eval", {}).get("mate")
    keep = (
        MAX_MATE_PLIES
        if mate is not None and mate != 0 and len(pv) <= MAX_MATE_PLIES
        else MAX_PLIES
    )
    return [tag for tag in motifs_uci(fen_before, pv[:keep]) if tag not in NOT_MISSED]


def _side(moves, classifications, white: bool, white_starts: bool) -> dict:
    stats = summarize(moves, classifications, white, white_starts)
    return {
        "moves": stats.moves,
        "errors": stats.errors,
        "movesOtherwise": stats.moves_otherwise,
        "errorsOtherwise": stats.errors_otherwise,
    }


def add_tags(report: dict, time_control: str) -> dict:
    """A copy of report (contract form) with the derived fields added: v2 tags and the
    move quality (analysis/quality.py)."""
    moves = [dict(move) for move in report["moves"]]
    boards = positions(report["initialFen"], [move["uci"] for move in moves])
    division = divide(boards)
    clocks = clock_moves(
        time_control,
        [move["clockSeconds"] for move in moves],
        [move["timeSpentSeconds"] for move in moves],
    )
    for move, before, clock in zip(moves, boards, clocks, strict=False):
        move["phase"] = division.phase(move["ply"])
        move["inTimeTrouble"] = clock.in_time_trouble
        move["missedMotifs"] = _missed_motifs(before.fen(), move)

    by_ply = {move["ply"]: move for move in moves}
    critical = [
        {**moment, "missedMotifs": by_ply[moment["ply"]]["missedMotifs"]}
        for moment in report["criticalMoments"]
    ]

    limit = threshold(time_control)
    # Without clocks in the PGN, nothing can be said about time trouble.
    has_clocks = any(move["clockSeconds"] is not None for move in moves)
    time_trouble = None
    if limit is not None and has_clocks:
        classifications = [move["classification"] for move in moves]
        white_starts = boards[0].turn
        time_trouble = {
            "thresholdSeconds": limit,
            "white": _side(clocks, classifications, True, white_starts),
            "black": _side(clocks, classifications, False, white_starts),
        }

    book = load_book()
    in_book = book.in_book if book is not None else None
    version = _version(book)
    for move, quality in zip(moves, classify_moves(report, in_book), strict=True):
        move["quality"] = quality

    return {
        **report,
        "moves": moves,
        "criticalMoments": critical,
        "phases": {"middlegameStart": division.middle, "endgameStart": division.end},
        "timeTrouble": time_trouble,
        "qualityCounts": counts(moves),
        "tagsVersion": version,
    }


def _version(book) -> str:
    return f"{TAGS_VERSION};book={len(book.positions) if book is not None else 0}"


def tags_version() -> str:
    """Version of the derived fields with the opening list as it is now."""
    return _version(load_book())


def needs_tags(report: dict) -> bool:
    """Tagged with older rules or another opening list (or none): tag again on read. The
    stored key tagsVersion is not part of the contract and not sent."""
    return report.get("tagsVersion") != tags_version()


def current_report(analysis, time_control: str) -> dict:
    """The stored report of a finished analysis, tagged again first if needed (no engine).
    The new report is kept on the analysis; the caller commits."""
    if needs_tags(analysis.result):
        analysis.result = add_tags(analysis.result, time_control)
    return analysis.result
