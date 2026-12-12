//! Static evaluation: a number in centipawns (100 = one pawn) saying how good the position
//! is for the side to move. Deliberately simple and written from general principles, not
//! taken from another engine:
//!
//! - Material: pawn 100, knight 320, bishop 330, rook 500, queen 900.
//! - Placement bonuses computed from rules instead of hand-typed tables: knights, bishops
//!   and queens like the centre, pawns like to advance (centre pawns a little more), rooks
//!   like the seventh rank, the king hides on its back rank while there is material on the
//!   board and walks to the centre in the endgame.
//!
//! The king's two wishes are blended by the game phase (how much non-pawn material is left),
//! so the evaluation changes smoothly instead of jumping when the endgame "starts".

use crate::board::Board;
use crate::types::{Color, PieceKind, Square};

pub const fn piece_value(kind: PieceKind) -> i32 {
    match kind {
        PieceKind::Pawn => 100,
        PieceKind::Knight => 320,
        PieceKind::Bishop => 330,
        PieceKind::Rook => 500,
        PieceKind::Queen => 900,
        PieceKind::King => 0,
    }
}

/// Phase weight per piece kind: 24 with all pieces on the board, 0 with only kings and pawns.
const fn phase_weight(kind: PieceKind) -> i32 {
    match kind {
        PieceKind::Knight | PieceKind::Bishop => 1,
        PieceKind::Rook => 2,
        PieceKind::Queen => 4,
        PieceKind::Pawn | PieceKind::King => 0,
    }
}
const MAX_PHASE: i32 = 24;

/// Distance from the four centre squares: 0 on d4/e4/d5/e5, 3 on the edge.
fn center_distance(square: Square) -> i32 {
    let off = |x: u8| if x < 4 { 3 - x as i32 } else { x as i32 - 4 };
    off(square.file()).max(off(square.rank()))
}

/// Rank seen from the piece's own side: 0 = its back rank, 7 = the opponent's.
fn relative_rank(color: Color, square: Square) -> i32 {
    match color {
        Color::White => square.rank() as i32,
        Color::Black => 7 - square.rank() as i32,
    }
}

/// Placement bonus for everything but the king.
fn placement(kind: PieceKind, color: Color, square: Square) -> i32 {
    let centrality = 3 - center_distance(square); // 3 in the centre, 0 on the edge
    match kind {
        PieceKind::Pawn => {
            let advance = relative_rank(color, square) - 1; // 0 on the start rank
            let center_file = matches!(square.file(), 3 | 4);
            advance * 6 + if center_file && advance >= 1 { 10 } else { 0 }
        }
        PieceKind::Knight => centrality * 10 - 15,
        PieceKind::Bishop => centrality * 5,
        PieceKind::Rook => {
            if relative_rank(color, square) == 6 {
                15
            } else {
                0
            }
        }
        PieceKind::Queen => centrality * 3,
        PieceKind::King => 0,
    }
}

/// King bonus in the middlegame (shelter) and in the endgame (activity).
fn king_placement(color: Color, square: Square) -> (i32, i32) {
    let rank = relative_rank(color, square);
    let middlegame = if rank == 0 {
        // Castled squares (b, c, g, h) are safest; e/d in the middle less so.
        if matches!(square.file(), 1 | 2 | 6 | 7) {
            20
        } else {
            0
        }
    } else {
        -15 * rank
    };
    let endgame = (3 - center_distance(square)) * 10;
    (middlegame, endgame)
}

/// Score in centipawns from the side to move's point of view.
pub fn evaluate(board: &Board) -> i32 {
    let mut score = 0; // from White's point of view
    let mut phase = 0;
    let mut king_mid = 0;
    let mut king_end = 0;
    for color in Color::ALL {
        let sign = if color == Color::White { 1 } else { -1 };
        for kind in PieceKind::ALL {
            for square in board.pieces_of(color, kind) {
                phase += phase_weight(kind);
                if kind == PieceKind::King {
                    let (mid, end) = king_placement(color, square);
                    king_mid += sign * mid;
                    king_end += sign * end;
                } else {
                    score += sign * (piece_value(kind) + placement(kind, color, square));
                }
            }
        }
    }
    let phase = phase.min(MAX_PHASE);
    score += (king_mid * phase + king_end * (MAX_PHASE - phase)) / MAX_PHASE;
    match board.side_to_move() {
        Color::White => score,
        Color::Black => -score,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::board::START_FEN;

    fn eval(fen: &str) -> i32 {
        evaluate(&Board::from_fen(fen).unwrap())
    }

    #[test]
    fn start_position_is_balanced() {
        assert_eq!(eval(START_FEN), 0);
    }

    #[test]
    fn the_score_flips_with_the_side_to_move() {
        let white = eval("r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3");
        let black = eval("r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 2 3");
        assert_eq!(white, -black);
    }

    #[test]
    fn extra_material_counts() {
        // White is a queen up: clearly better for White, clearly worse for Black to move.
        assert!(eval("4k3/8/8/8/8/8/8/3QK3 w - - 0 1") > 800);
        assert!(eval("4k3/8/8/8/8/8/8/3QK3 b - - 0 1") < -800);
    }

    #[test]
    fn central_knight_beats_corner_knight() {
        let center = eval("4k3/8/8/8/3N4/8/8/4K3 w - - 0 1");
        let corner = eval("4k3/8/8/8/8/8/8/N3K3 w - - 0 1");
        assert!(center > corner);
    }

    #[test]
    fn king_walks_to_the_centre_in_the_endgame() {
        let active = eval("8/8/8/4k3/8/8/4P3/4K3 b - - 0 1");
        let passive = eval("4k3/8/8/8/8/8/4P3/4K3 b - - 0 1");
        assert!(active > passive);
    }
}
