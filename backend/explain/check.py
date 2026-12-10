"""Check that an explanation names no move outside the engine facts.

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
