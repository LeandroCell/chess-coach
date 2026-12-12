//! Attack sets: which squares a piece on a given square attacks.
//!
//! Knights, kings and pawns ("leapers") always attack the same squares from a given square,
//! so these come from tables built at compile time. Bishops, rooks and queens ("sliders")
//! stop at the first piece in each direction; their attacks are computed by walking the rays.
//! Walking is simple and clearly correct; faster schemes (magic bitboards) can replace it
//! later without changing the interface.

use crate::bitboard::Bitboard;
use crate::types::{Color, Square};

const KNIGHT_STEPS: [(i8, i8); 8] = [
    (1, 2),
    (2, 1),
    (2, -1),
    (1, -2),
    (-1, -2),
    (-2, -1),
    (-2, 1),
    (-1, 2),
];
const KING_STEPS: [(i8, i8); 8] = [
    (1, 0),
    (1, 1),
    (0, 1),
    (-1, 1),
    (-1, 0),
    (-1, -1),
    (0, -1),
    (1, -1),
];
const BISHOP_DIRECTIONS: [(i8, i8); 4] = [(1, 1), (-1, 1), (-1, -1), (1, -1)];
const ROOK_DIRECTIONS: [(i8, i8); 4] = [(1, 0), (0, 1), (-1, 0), (0, -1)];

/// For each square, the squares one step (file, rank) away that are still on the board.
const fn leaper_table(steps: &[(i8, i8)]) -> [u64; 64] {
    let mut table = [0u64; 64];
    let mut square = 0;
    while square < 64 {
        let (file, rank) = ((square % 8) as i8, (square / 8) as i8);
        let mut i = 0;
        while i < steps.len() {
            let (f, r) = (file + steps[i].0, rank + steps[i].1);
            if f >= 0 && f < 8 && r >= 0 && r < 8 {
                table[square] |= 1 << (r * 8 + f);
            }
            i += 1;
        }
        square += 1;
    }
    table
}

static KNIGHT: [u64; 64] = leaper_table(&KNIGHT_STEPS);
static KING: [u64; 64] = leaper_table(&KING_STEPS);
/// Pawn captures per colour: White diagonally up, Black diagonally down.
static PAWN: [[u64; 64]; 2] = [
    leaper_table(&[(-1, 1), (1, 1)]),
    leaper_table(&[(-1, -1), (1, -1)]),
];

pub fn knight_attacks(square: Square) -> Bitboard {
    Bitboard(KNIGHT[square.index()])
}

pub fn king_attacks(square: Square) -> Bitboard {
    Bitboard(KING[square.index()])
}

/// Squares a pawn of this colour on `square` attacks (captures diagonally forward).
pub fn pawn_attacks(color: Color, square: Square) -> Bitboard {
    Bitboard(PAWN[color.index()][square.index()])
}

/// Walks each ray until the board edge or the first occupied square (included: it may be
/// an enemy piece to capture; own pieces are removed by the caller).
fn slide(square: Square, occupied: Bitboard, directions: &[(i8, i8)]) -> Bitboard {
    let mut attacks = 0u64;
    for &(df, dr) in directions {
        let (mut file, mut rank) = (square.file() as i8, square.rank() as i8);
        loop {
            file += df;
            rank += dr;
            if !(0..8).contains(&file) || !(0..8).contains(&rank) {
                break;
            }
            let bit = 1u64 << (rank * 8 + file);
            attacks |= bit;
            if occupied.0 & bit != 0 {
                break;
            }
        }
    }
    Bitboard(attacks)
}

pub fn bishop_attacks(square: Square, occupied: Bitboard) -> Bitboard {
    slide(square, occupied, &BISHOP_DIRECTIONS)
}

pub fn rook_attacks(square: Square, occupied: Bitboard) -> Bitboard {
    slide(square, occupied, &ROOK_DIRECTIONS)
}

pub fn queen_attacks(square: Square, occupied: Bitboard) -> Bitboard {
    bishop_attacks(square, occupied) | rook_attacks(square, occupied)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sq(text: &str) -> Square {
        Square::parse(text).unwrap()
    }

    fn names(set: Bitboard) -> Vec<String> {
        set.into_iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn leapers_stay_on_the_board() {
        assert_eq!(names(knight_attacks(sq("a1"))), ["c2", "b3"]);
        assert_eq!(knight_attacks(sq("e4")).count(), 8);
        assert_eq!(king_attacks(sq("h8")).count(), 3);
        assert_eq!(king_attacks(sq("e4")).count(), 8);
        assert_eq!(names(pawn_attacks(Color::White, sq("a2"))), ["b3"]);
        assert_eq!(names(pawn_attacks(Color::Black, sq("e5"))), ["d4", "f4"]);
    }

    #[test]
    fn sliders_stop_at_the_first_piece() {
        let empty = Bitboard::EMPTY;
        assert_eq!(rook_attacks(sq("a1"), empty).count(), 14);
        assert_eq!(bishop_attacks(sq("d4"), empty).count(), 13);
        assert_eq!(queen_attacks(sq("d4"), empty).count(), 27);
        let blockers = Bitboard::from_square(sq("a3")) | Bitboard::from_square(sq("c1"));
        assert_eq!(
            names(rook_attacks(sq("a1"), blockers)),
            ["b1", "c1", "a2", "a3"]
        );
    }
}
