//! Legal move generation and perft.
//!
//! Approach: first generate all pseudo-legal moves (moves that follow how the pieces move
//! but may leave the own king in check), then play each one and drop it if the king is
//! attacked afterwards. That is slower than generating only legal moves directly, but
//! simple and hard to get wrong: pins, checks, discovered checks and the en-passant pin
//! all fall out of the same final test. Perft (counting all move sequences to a depth)
//! checks the result against known numbers.

use crate::attacks::{
    bishop_attacks, king_attacks, knight_attacks, pawn_attacks, queen_attacks, rook_attacks,
};
use crate::bitboard::Bitboard;
use crate::board::{Board, CastlingRights};
use crate::moves::{Move, MoveKind};
use crate::types::{Color, PieceKind, Square};

const PROMOTIONS: [PieceKind; 4] = [
    PieceKind::Queen,
    PieceKind::Rook,
    PieceKind::Bishop,
    PieceKind::Knight,
];

/// All legal moves of the side to move.
pub fn legal_moves(board: &Board) -> Vec<Move> {
    let us = board.side_to_move();
    let mut moves = Vec::with_capacity(64);
    pseudo_legal_moves(board, &mut moves);
    moves.retain(|&mv| {
        let next = board.make_move(mv);
        !next.is_attacked(next.king_square(us), us.opponent())
    });
    moves
}

/// The legal move written in UCI notation ("e2e4", "e7e8q"), if there is one.
pub fn parse_uci(board: &Board, text: &str) -> Option<Move> {
    legal_moves(board)
        .into_iter()
        .find(|mv| mv.to_string() == text)
}

/// Number of move sequences of exactly `depth` plies from this position.
pub fn perft(board: &Board, depth: u32) -> u64 {
    if depth == 0 {
        return 1;
    }
    let moves = legal_moves(board);
    if depth == 1 {
        return moves.len() as u64;
    }
    moves
        .iter()
        .map(|&mv| perft(&board.make_move(mv), depth - 1))
        .sum()
}

/// Perft per first move, sorted by UCI text: compare with another engine's "divide"
/// output to find which move a wrong total comes from.
pub fn divide(board: &Board, depth: u32) -> Vec<(String, u64)> {
    let mut counts: Vec<(String, u64)> = legal_moves(board)
        .into_iter()
        .map(|mv| {
            (
                mv.to_string(),
                perft(&board.make_move(mv), depth.saturating_sub(1)),
            )
        })
        .collect();
    counts.sort();
    counts
}

fn pseudo_legal_moves(board: &Board, moves: &mut Vec<Move>) {
    let us = board.side_to_move();
    let own = board.occupied_by(us);
    let occupied = board.occupied();

    pawn_moves(board, moves);

    let targets = !own;
    for from in board.pieces_of(us, PieceKind::Knight) {
        add_all(moves, from, knight_attacks(from) & targets);
    }
    for from in board.pieces_of(us, PieceKind::Bishop) {
        add_all(moves, from, bishop_attacks(from, occupied) & targets);
    }
    for from in board.pieces_of(us, PieceKind::Rook) {
        add_all(moves, from, rook_attacks(from, occupied) & targets);
    }
    for from in board.pieces_of(us, PieceKind::Queen) {
        add_all(moves, from, queen_attacks(from, occupied) & targets);
    }
    let king = board.king_square(us);
    add_all(moves, king, king_attacks(king) & targets);
    castling_moves(board, moves);
}

fn add_all(moves: &mut Vec<Move>, from: Square, targets: Bitboard) {
    moves.extend(
        targets
            .into_iter()
            .map(|to| Move::new(from, to, MoveKind::Normal)),
    );
}

fn pawn_moves(board: &Board, moves: &mut Vec<Move>) {
    let us = board.side_to_move();
    let empty = !board.occupied();
    let enemy = board.occupied_by(us.opponent());
    let (forward, start_rank, last_rank) = match us {
        Color::White => (8, 1, 7),
        Color::Black => (-8, 6, 0),
    };
    let add = |moves: &mut Vec<Move>, from: Square, to: Square| {
        if to.rank() == last_rank {
            moves.extend(PROMOTIONS.map(|piece| Move::promotion(from, to, piece)));
        } else {
            moves.push(Move::new(from, to, MoveKind::Normal));
        }
    };

    for from in board.pieces_of(us, PieceKind::Pawn) {
        // Pawns never stand on the last rank, so one step forward stays on the board.
        let one = from.offset(forward).expect("pawn is not on the last rank");
        if empty.contains(one) {
            add(moves, from, one);
            if from.rank() == start_rank {
                let two = one
                    .offset(forward)
                    .expect("start rank is far from the edge");
                if empty.contains(two) {
                    moves.push(Move::new(from, two, MoveKind::DoublePush));
                }
            }
        }
        for to in pawn_attacks(us, from) & enemy {
            add(moves, from, to);
        }
        if let Some(target) = board.en_passant()
            && pawn_attacks(us, from).contains(target)
        {
            moves.push(Move::new(from, target, MoveKind::EnPassant));
        }
    }
}

/// Castling: the right is still there, the rook stands in its corner, the squares between
/// king and rook are empty, and the king is not in check and does not pass through an
/// attacked square. (Landing on an attacked square is caught by the legality test.)
fn castling_moves(board: &Board, moves: &mut Vec<Move>) {
    let us = board.side_to_move();
    let them = us.opponent();
    let (rank, kingside, queenside) = match us {
        Color::White => (
            0,
            CastlingRights::WHITE_KINGSIDE,
            CastlingRights::WHITE_QUEENSIDE,
        ),
        Color::Black => (
            7,
            CastlingRights::BLACK_KINGSIDE,
            CastlingRights::BLACK_QUEENSIDE,
        ),
    };
    let king = Square::new(4, rank);
    if board.king_square(us) != king || board.is_attacked(king, them) {
        return;
    }
    let rooks = board.pieces_of(us, PieceKind::Rook);
    let empty = |files: &[u8]| {
        files
            .iter()
            .all(|&f| board.piece_at(Square::new(f, rank)).is_none())
    };
    let safe = |file: u8| !board.is_attacked(Square::new(file, rank), them);

    if board.castling().has(kingside)
        && rooks.contains(Square::new(7, rank))
        && empty(&[5, 6])
        && safe(5)
    {
        moves.push(Move::new(king, Square::new(6, rank), MoveKind::Castle));
    }
    if board.castling().has(queenside)
        && rooks.contains(Square::new(0, rank))
        && empty(&[1, 2, 3])
        && safe(3)
    {
        moves.push(Move::new(king, Square::new(2, rank), MoveKind::Castle));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::board::START_FEN;

    fn board(fen: &str) -> Board {
        Board::from_fen(fen).unwrap()
    }

    fn uci(board: &Board) -> Vec<String> {
        let mut moves: Vec<String> = legal_moves(board).iter().map(Move::to_string).collect();
        moves.sort();
        moves
    }

    #[test]
    fn start_position_has_twenty_moves() {
        assert_eq!(legal_moves(&board(START_FEN)).len(), 20);
    }

    #[test]
    fn en_passant_capture_removes_the_pawn() {
        let before = board("rnbqkbnr/1pp1pppp/p7/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3");
        let mv = parse_uci(&before, "e5d6").expect("en passant is legal");
        assert_eq!(mv.kind, MoveKind::EnPassant);
        let after = before.make_move(mv);
        assert_eq!(
            after.to_fen(),
            "rnbqkbnr/1pp1pppp/p2P4/8/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 3"
        );
    }

    #[test]
    fn double_push_sets_the_en_passant_square() {
        let after = board(START_FEN).make_move(parse_uci(&board(START_FEN), "e2e4").unwrap());
        assert_eq!(
            after.to_fen(),
            "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1"
        );
    }

    #[test]
    fn castling_moves_the_rook_and_drops_the_rights() {
        let before = board("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
        let after = before.make_move(parse_uci(&before, "e1g1").unwrap());
        assert_eq!(after.to_fen(), "r3k2r/8/8/8/8/8/8/R4RK1 b kq - 1 1");
        let after = after.make_move(parse_uci(&after, "e8c8").unwrap());
        assert_eq!(after.to_fen(), "2kr3r/8/8/8/8/8/8/R4RK1 w - - 2 2");
    }

    #[test]
    fn no_castling_out_of_or_through_check() {
        // Black rook on f8 covers f1: no short castling; long castling is fine.
        let through = board("4kr2/8/8/8/8/8/8/R3K2R w KQ - 0 1");
        assert!(!uci(&through).contains(&"e1g1".to_string()));
        assert!(uci(&through).contains(&"e1c1".to_string()));
        // Rook on e8 gives check: no castling at all.
        let in_check = board("4r1k1/8/8/8/8/8/8/R3K2R w KQ - 0 1");
        assert!(!uci(&in_check).iter().any(|m| m == "e1g1" || m == "e1c1"));
    }

    #[test]
    fn capturing_a_rook_in_its_corner_removes_that_right() {
        let before = board("r3k2r/8/8/8/8/8/6b1/R3K2R b KQkq - 0 1");
        let after = before.make_move(parse_uci(&before, "g2h1").unwrap());
        assert_eq!(after.castling().to_string(), "Qkq");
    }

    #[test]
    fn promotions_offer_four_pieces() {
        let moves = uci(&board("8/P6k/8/8/8/8/8/K7 w - - 0 1"));
        for promo in ["a7a8q", "a7a8r", "a7a8b", "a7a8n"] {
            assert!(moves.contains(&promo.to_string()), "{promo}");
        }
    }

    #[test]
    fn pinned_pieces_may_not_leave_the_line() {
        // The knight on e2 is pinned by the rook on e8 and has no legal move.
        let moves = uci(&board("4r1k1/8/8/8/8/8/4N3/4K3 w - - 0 1"));
        assert!(!moves.iter().any(|m| m.starts_with("e2")));
    }

    #[test]
    fn checkmate_and_stalemate_have_no_moves() {
        let mate = board("R5k1/5ppp/8/8/8/8/8/6K1 b - - 1 1");
        assert!(mate.in_check() && legal_moves(&mate).is_empty());
        let stalemate = board("7k/5Q2/8/8/8/8/8/6K1 b - - 0 1");
        assert!(!stalemate.in_check() && legal_moves(&stalemate).is_empty());
    }

    #[test]
    fn divide_sums_to_perft() {
        let start = board(START_FEN);
        let parts = divide(&start, 2);
        assert_eq!(parts.len(), 20);
        assert_eq!(parts.iter().map(|(_, n)| n).sum::<u64>(), perft(&start, 2));
    }
}
