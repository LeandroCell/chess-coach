"""Facts for one move of an analysed game, taken only from the stored engine analysis.

The language model gets these facts and nothing else; every move it may name is listed in
`allowed_moves` (played move, best move, engine lines before and after the move).
"""

from dataclasses import dataclass, field

PV_PLIES = 6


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
    return MoveFacts(
        move_number=move["moveNumber"],
        color=move["color"],
        played=move["san"],
        best=best["san"] if best else None,
        classification=move["classification"],
        win_before=_mover_view(before_white, move["color"]),
        win_after=_mover_view(move["winPercent"], move["color"]),
        best_line=list(lines[0].get("pvSan", []))[:PV_PLIES] if lines else [],
        reply_line=list(next_lines[0].get("pvSan", []))[:PV_PLIES] if next_lines else [],
        phase=move.get("phase"),
        motifs=list(move.get("missedMotifs", [])),
        in_time_trouble=bool(move.get("inTimeTrouble", False)),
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
        f"Gespielter Zug: {facts.move_number}{dots} {facts.played}",
        f"Einstufung durch Stockfish: {rating}",
        f"Gewinnchance des Ziehenden vorher: {facts.win_before} %",
        f"Gewinnchance des Ziehenden nachher: {facts.win_after} %",
    ]
    if facts.best and facts.best != facts.played:
        lines.append(f"Bester Zug laut Stockfish: {facts.best}")
    if facts.best_line:
        lines.append(f"Beste Fortsetzung ab der Stellung vor dem Zug: {' '.join(facts.best_line)}")
    if facts.reply_line:
        lines.append(f"Stockfish-Linie nach dem gespielten Zug: {' '.join(facts.reply_line)}")
    if facts.phase:
        lines.append(f"Spielphase: {facts.phase}")
    if facts.motifs:
        lines.append(f"Übersehene Taktikmotive (Lichess-Namen): {', '.join(facts.motifs)}")
    if facts.in_time_trouble:
        lines.append("Der Zug fiel in Zeitnot.")
    return "\n".join(lines)
