"""Tactical motif tags for an engine line, named like the Lichess puzzle themes.

Own, simplified detectors (lichess-puzzler is AGPL, so no code is copied from it). The input
is a position and the engine's best line from the side to move; the tags describe what that
line does, e.g. for a missed tactic: "fork", "hangingPiece", "mateIn2", "promotion".
Stockfish decides which line is best; this only names what happens in it.

Checked against 4000 Lichess puzzles (2026-12-10): every Lichess tag of these kinds was found;
of our tags, fork, mate, mateInN and promotion agree in 98-100 %, hangingPiece and
backRankMate only in about 60 % (Lichess also looks at the move before the puzzle and uses
finer rules), so treat those two as hints.
"""

import chess

VALUES = {chess.PAWN: 1, chess.KNIGHT: 3, chess.BISHOP: 3, chess.ROOK: 5, chess.QUEEN: 9}


def _value(piece: chess.Piece) -> int:
    return VALUES.get(piece.piece_type, 100)  # the king counts as more than any piece


def _is_hanging(board: chess.Board, square: chess.Square) -> bool:
    piece = board.piece_at(square)
    return piece is not None and not board.attackers(piece.color, square)


def _is_safe(board: chess.Board, square: chess.Square) -> bool:
    """Taking the piece on square wins nothing: unattacked, or defended and no cheaper attacker."""
    piece = board.piece_at(square)
    assert piece is not None
    attackers = board.attackers(not piece.color, square)
    if not attackers:
        return True
    if not board.attackers(piece.color, square):
        return False
    return min(_value(board.piece_at(a)) for a in attackers) >= _value(piece)


def _fork(board: chess.Board, move: chess.Move) -> bool:
    """After move, the moved piece attacks two targets: more valuable or undefended pieces."""
    after = board.copy(stack=False)
    after.push(move)
    piece = after.piece_at(move.to_square)
    if piece is None or not _is_safe(after, move.to_square):
        return False
    targets = 0
    for square in after.attacks(move.to_square):
        target = after.piece_at(square)
        if target is None or target.color == piece.color or target.piece_type == chess.PAWN:
            continue
        if _value(target) > _value(piece) or (
            _is_hanging(after, square)
            and square not in after.attackers(target.color, move.to_square)
        ):
            targets += 1
    return targets >= 2


def _hanging_piece(board: chess.Board, move: chess.Move) -> bool:
    """The first move takes an undefended piece (not a pawn)."""
    captured = board.piece_at(move.to_square)
    return (
        captured is not None
        and captured.piece_type != chess.PAWN
        and _is_hanging(board, move.to_square)
    )


def _material(board: chess.Board, color: chess.Color) -> int:
    own = sum(_value(p) for p in board.piece_map().values() if p.color == color)
    other = sum(_value(p) for p in board.piece_map().values() if p.color != color)
    return own - other


def _keeps_material(board: chess.Board, line: list[chess.Move]) -> bool:
    """The solver's material balance after move 3 of the line is not below that after move 1."""
    if len(line) < 3:
        return True
    color = board.turn
    position = board.copy(stack=False)
    position.push(line[0])
    after_first = _material(position, color)
    position.push(line[1])
    position.push(line[2])
    return _material(position, color) >= after_first


def motifs(board: chess.Board, line: list[chess.Move]) -> list[str]:
    """Sorted motif tags for line, played from board (side to move = the solver)."""
    tags: set[str] = set()
    if not line:
        return []
    if _hanging_piece(board, line[0]) and _keeps_material(board, line):
        tags.add("hangingPiece")
    position = board.copy(stack=False)
    for index, move in enumerate(line):
        own = index % 2 == 0
        if own:
            # A fork needs a follow-up: the last move of the line cannot collect anything.
            if index < len(line) - 1 and _fork(position, move):
                tags.add("fork")
            if move.promotion:
                tags.add("promotion" if move.promotion == chess.QUEEN else "underPromotion")
            if position.is_en_passant(move):
                tags.add("enPassant")
            if position.is_castling(move):
                tags.add("castling")
        position.push(move)
        if own and len(position.checkers()) > 1:
            tags.add("doubleCheck")
    if position.is_checkmate() and len(line) % 2 == 1:
        tags.add("mate")
        own_moves = (len(line) + 1) // 2
        tags.add(f"mateIn{min(own_moves, 5)}")  # Lichess: mateIn5 = five or more
        last = line[-1]
        if position.piece_type_at(last.to_square) == chess.KNIGHT and _smothered(position):
            tags.add("smotheredMate")
        if _back_rank(position):
            tags.add("backRankMate")
    return sorted(tags)


def _smothered(board: chess.Board) -> bool:
    king = board.king(board.turn)
    assert king is not None
    return all(
        (piece := board.piece_at(square)) is not None and piece.color == board.turn
        for square in chess.SquareSet(chess.BB_KING_ATTACKS[king])
    )


def _back_rank(board: chess.Board) -> bool:
    """Mate by a rook or queen along the home rank; the king is walled in by its own pieces."""
    king = board.king(board.turn)
    assert king is not None
    home = 0 if board.turn == chess.WHITE else 7
    if chess.square_rank(king) != home:
        return False
    checker = next(iter(board.checkers()))
    if board.piece_type_at(checker) not in (chess.ROOK, chess.QUEEN):
        return False
    if chess.square_rank(checker) != home:
        return False
    front = home + (1 if board.turn == chess.WHITE else -1)
    escapes = [
        s for s in chess.SquareSet(chess.BB_KING_ATTACKS[king]) if chess.square_rank(s) == front
    ]
    return all(board.color_at(s) == board.turn for s in escapes)


def motifs_uci(fen: str, ucis: list[str]) -> list[str]:
    board = chess.Board(fen)
    return motifs(board, [chess.Move.from_uci(uci) for uci in ucis])
