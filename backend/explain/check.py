"""Check that an explanation names no move outside the engine facts, and no move with the
wrong piece (issue #63: "Qf6" called a knight move).

Tokens that are clearly moves are checked: piece moves (Nf3), captures (exd5), castling,
promotions and moves with + or #. A bare square such as "e5" is not checked, because it is
just as often a square as a pawn move.
"""

import re

MOVE = re.compile(
    r"(?<![\w-])(O-O-O|O-O|[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8](?:=[QRBN])?"
    r"|[a-h][18]=[QRBN]|[a-h][1-8][+#])[+#]?(?![\w-])"
)


def _plain(san: str) -> str:
    return san.rstrip("+#!?")


def unknown_moves(text: str, allowed: set[str]) -> list[str]:
    """Moves in the text that are not among the allowed SAN moves (order kept, no repeats)."""
    allowed_plain = {_plain(san) for san in allowed}
    found = []
    for match in MOVE.finditer(text):
        move = _plain(match.group(0))
        if move not in allowed_plain and move not in found:
            found.append(move)
    return found


PIECE_WORDS = {
    "könig": "K",
    "dame": "Q",
    "turm": "R",
    "läufer": "B",
    "springer": "N",
    "bauer": "P",
}
# A piece word (also inflected or compound: Springerzug, Läufers, Bauern) right next to a
# move token, only joined by punctuation or small words ("Springerzug Qf6", "Qf6 (Springer)",
# "Qf6, ein Springerzug", "der Springer nach Nf3"). Looser sentences ("Nd4 lässt den Läufer
# stehen") are not judged.
_WORD = r"(König|Dame|Turm|Läufer|Springer|Bauer)\w*"
_SMALL = r"(?:nach|auf|mit|zieht|zog|ein|einen|eine|einem|als|der|die|das|dem|den|mit dem)"
_GAP = r"\s*[(:,\u2013-]?\s*(?:" + _SMALL + r"\s+){0,2}"
_SAN = MOVE.pattern
_BEFORE = re.compile(_WORD + _GAP + _SAN, re.IGNORECASE)
_AFTER = re.compile(_SAN + _GAP + _WORD, re.IGNORECASE)


def _piece_of(san: str) -> str:
    if san.startswith("O-O"):
        return "K"
    return san[0] if san[0] in "KQRBN" else "P"


def wrong_pieces(text: str) -> list[str]:
    """Moves the text ties to a different piece, e.g. 'der Springer zieht Qf6'."""
    found = []
    for pattern, word_group, move_group in ((_BEFORE, 1, 2), (_AFTER, 2, 1)):
        for match in pattern.finditer(text):
            word = match.group(word_group).lower()
            move = _plain(match.group(move_group))
            if PIECE_WORDS[word] != _piece_of(move) and move not in found:
                found.append(move)
    return found
