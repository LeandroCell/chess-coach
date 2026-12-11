"""Facts for one move of an analysed game, taken only from the stored engine analysis.

The language model gets these facts and nothing else; every move it may name is listed in
`allowed_moves` (played move, best move, engine lines before and after the move).
"""

from dataclasses import dataclass, field

import chess

PV_PLIES = 6

PIECE_DE = {
    chess.PAWN: "Bauer",
    chess.KNIGHT: "Springer",
    chess.BISHOP: "Läufer",
    chess.ROOK: "Turm",
    chess.QUEEN: "Dame",
    chess.KING: "König",
}
VALUES = {chess.PAWN: 1, chess.KNIGHT: 3, chess.BISHOP: 3, chess.ROOK: 5, chess.QUEEN: 9}


def describe(board: chess.Board, san: str) -> str | None:
    """'Springer von g1 nach f3, schlägt Bauer, Schach' for a SAN move in this position.

    Only rules (python-chess), no evaluation: the model gets the piece and what happens,
    so it does not have to read the notation itself (issue #63).
    """
    try:
        move = board.parse_san(san)
    except ValueError:
        return None
    if board.is_castling(move):
        text = "kurze Rochade" if board.is_kingside_castling(move) else "lange Rochade"
    else:
        piece = board.piece_at(move.from_square)
        text = (
            f"{PIECE_DE[piece.piece_type]} von {chess.square_name(move.from_square)} "
            f"nach {chess.square_name(move.to_square)}"
        )
        if board.is_en_passant(move):
            text += ", schlägt Bauer en passant"
        elif board.is_capture(move):
            text += f", schlägt {PIECE_DE[board.piece_at(move.to_square).piece_type]}"
        if move.promotion:
            text += f", wird zur {PIECE_DE[move.promotion]}"
    board.push(move)
    if board.is_checkmate():
        text += ", Matt"
    elif board.is_check():
        text += ", Schach"
    board.pop()
    return text


def material(board: chess.Board, color: chess.Color) -> int:
    """Material balance in pawns from this side's view."""
    return sum(
        value * (len(board.pieces(piece, color)) - len(board.pieces(piece, not color)))
        for piece, value in VALUES.items()
    )


def material_after(fen: str, line: list[str], color: chess.Color) -> int | None:
    board = chess.Board(fen)
    for san in line:
        try:
            board.push_san(san)
        except ValueError:
            return None
    return material(board, color)


@dataclass(frozen=True)
class MoveFacts:
    move_number: int
    color: str  # white / black: who played the move
    played: str  # SAN
    best: str | None
    classification: str
    win_before: float  # mover's win chance before the move, 0-100
    win_after: float  # mover's win chance after the move
    best_line: list[str] = field(default_factory=list)  # SAN from the position before
    reply_line: list[str] = field(default_factory=list)  # engine line after the played move
    phase: str | None = None
    motifs: list[str] = field(default_factory=list)
    in_time_trouble: bool = False
    played_detail: str | None = None  # e.g. "Springer von g1 nach f3, Schach"
    best_detail: str | None = None
    material_now: int | None = None  # mover's material balance before the move, in pawns
    material_best: int | None = None  # ... at the end of the best line
    material_reply: int | None = None  # ... at the end of the line after the played move

    @property
    def allowed_moves(self) -> set[str]:
        moves = {self.played, *self.best_line, *self.reply_line}
        if self.best:
            moves.add(self.best)
        return moves


def _mover_view(white_percent: float, color: str) -> float:
    return round(white_percent if color == "white" else 100 - white_percent, 1)


def move_facts(result: dict, ply: int) -> MoveFacts | None:
    """Facts for the move with this ply (1-based); None if the game has no such move."""
    moves = result["moves"]
    if not 1 <= ply <= len(moves):
        return None
    move = moves[ply - 1]
    before_white = moves[ply - 2]["winPercent"] if ply > 1 else result["initialWinPercent"]
    lines = move.get("lines") or []
    next_lines = (moves[ply].get("lines") or []) if ply < len(moves) else []
    best = move.get("bestMove")
    fen_before = moves[ply - 2]["fenAfter"] if ply > 1 else result["initialFen"]
    board = chess.Board(fen_before)
    side = board.turn
    best_line = list(lines[0].get("pvSan", []))[:PV_PLIES] if lines else []
    reply_line = list(next_lines[0].get("pvSan", []))[:PV_PLIES] if next_lines else []
    return MoveFacts(
        move_number=move["moveNumber"],
        color=move["color"],
        played=move["san"],
        best=best["san"] if best else None,
        classification=move["classification"],
        win_before=_mover_view(before_white, move["color"]),
        win_after=_mover_view(move["winPercent"], move["color"]),
        best_line=best_line,
        reply_line=reply_line,
        phase=move.get("phase"),
        motifs=list(move.get("missedMotifs", [])),
        in_time_trouble=bool(move.get("inTimeTrouble", False)),
        played_detail=describe(board, move["san"]),
        best_detail=describe(board, best["san"]) if best else None,
        material_now=material(board, side),
        material_best=material_after(fen_before, best_line, side) if best_line else None,
        material_reply=material_after(move["fenAfter"], reply_line, side) if reply_line else None,
    )


CLASSIFICATION_DE = {
    "none": "ein ordentlicher Zug",
    "inaccuracy": "eine Ungenauigkeit",
    "mistake": "ein Fehler",
    "blunder": "ein Patzer",
}
COLOR_DE = {"white": "Weiß", "black": "Schwarz"}


def facts_text(facts: MoveFacts) -> str:
    """The facts as plain German lines for the prompt."""
    dots = "." if facts.color == "white" else "..."
    rating = CLASSIFICATION_DE.get(facts.classification, facts.classification)
    lines = [
        f"Am Zug: {COLOR_DE[facts.color]}",
        f"Gespielter Zug: {facts.move_number}{dots} {facts.played}"
        + (f" ({facts.played_detail})" if facts.played_detail else ""),
        f"Einstufung durch Stockfish: {rating}",
        f"Gewinnchance des Ziehenden vorher: {facts.win_before} %",
        f"Gewinnchance des Ziehenden nachher: {facts.win_after} %",
    ]
    if facts.best and facts.best != facts.played:
        lines.append(
            f"Bester Zug laut Stockfish: {facts.best}"
            + (f" ({facts.best_detail})" if facts.best_detail else "")
        )
    if facts.best_line:
        lines.append(f"Beste Fortsetzung ab der Stellung vor dem Zug: {' '.join(facts.best_line)}")
    if facts.reply_line:
        lines.append(f"Stockfish-Linie nach dem gespielten Zug: {' '.join(facts.reply_line)}")
    if facts.material_now is not None:
        lines.append(f"Materialbilanz des Ziehenden vor dem Zug: {facts.material_now:+d} Bauern")
    if facts.material_best is not None:
        lines.append(f"... am Ende der besten Fortsetzung: {facts.material_best:+d} Bauern")
    if facts.material_reply is not None:
        lines.append(
            f"... am Ende der Linie nach dem gespielten Zug: {facts.material_reply:+d} Bauern"
        )
    if facts.phase:
        lines.append(f"Spielphase: {facts.phase}")
    if facts.motifs:
        lines.append(f"Übersehene Taktikmotive (Lichess-Namen): {', '.join(facts.motifs)}")
    if facts.in_time_trouble:
        lines.append("Der Zug fiel in Zeitnot.")
    return "\n".join(lines)
