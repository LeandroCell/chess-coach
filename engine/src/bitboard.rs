//! Bitboards: a set of squares as one 64-bit number, bit `n` = square `n` (a1 = bit 0).
//!
//! Set operations become single CPU instructions: union is `|`, intersection is `&`,
//! "all squares not in the set" is `!`. Move generation later builds on this.

use std::ops::{BitAnd, BitAndAssign, BitOr, BitOrAssign, Not};

use crate::types::Square;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash)]
pub struct Bitboard(pub u64);

impl Bitboard {
    pub const EMPTY: Bitboard = Bitboard(0);

    pub const fn from_square(square: Square) -> Bitboard {
        Bitboard(1 << square.index())
    }

    pub const fn contains(self, square: Square) -> bool {
        self.0 & (1 << square.index()) != 0
    }

    pub const fn with(self, square: Square) -> Bitboard {
        Bitboard(self.0 | (1 << square.index()))
    }

    pub const fn without(self, square: Square) -> Bitboard {
        Bitboard(self.0 & !(1 << square.index()))
    }

    /// Number of squares in the set.
    pub const fn count(self) -> u32 {
        self.0.count_ones()
    }

    pub const fn is_empty(self) -> bool {
        self.0 == 0
    }

    /// The lowest square in the set, if any.
    pub const fn first(self) -> Option<Square> {
        if self.0 == 0 {
            None
        } else {
            Square::from_index(self.0.trailing_zeros() as u8)
        }
    }
}

impl BitOr for Bitboard {
    type Output = Bitboard;
    fn bitor(self, other: Bitboard) -> Bitboard {
        Bitboard(self.0 | other.0)
    }
}

impl BitAnd for Bitboard {
    type Output = Bitboard;
    fn bitand(self, other: Bitboard) -> Bitboard {
        Bitboard(self.0 & other.0)
    }
}

impl Not for Bitboard {
    type Output = Bitboard;
    fn not(self) -> Bitboard {
        Bitboard(!self.0)
    }
}

impl BitOrAssign for Bitboard {
    fn bitor_assign(&mut self, other: Bitboard) {
        self.0 |= other.0;
    }
}

impl BitAndAssign for Bitboard {
    fn bitand_assign(&mut self, other: Bitboard) {
        self.0 &= other.0;
    }
}

/// Squares of a bitboard from a1 upwards; takes the lowest bit each step.
pub struct Squares(u64);

impl Iterator for Squares {
    type Item = Square;

    fn next(&mut self) -> Option<Square> {
        let square = Bitboard(self.0).first()?;
        self.0 &= self.0 - 1; // clear the lowest set bit
        Some(square)
    }
}

impl IntoIterator for Bitboard {
    type Item = Square;
    type IntoIter = Squares;

    fn into_iter(self) -> Squares {
        Squares(self.0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sq(text: &str) -> Square {
        Square::parse(text).unwrap()
    }

    #[test]
    fn squares_can_be_added_removed_and_counted() {
        let set = Bitboard::EMPTY.with(sq("e4")).with(sq("a1")).with(sq("h8"));
        assert_eq!(set.count(), 3);
        assert!(set.contains(sq("e4")) && !set.contains(sq("e5")));
        assert_eq!(set.without(sq("e4")).count(), 2);
        assert_eq!(set.first(), Some(sq("a1")));
        assert!(Bitboard::EMPTY.is_empty() && Bitboard::EMPTY.first().is_none());
    }

    #[test]
    fn iteration_goes_from_a1_to_h8() {
        let set = Bitboard::from_square(sq("h8")) | Bitboard::from_square(sq("c2"));
        let squares: Vec<String> = set.into_iter().map(|s| s.to_string()).collect();
        assert_eq!(squares, ["c2", "h8"]);
    }

    #[test]
    fn set_operations_work_bitwise() {
        let a = Bitboard::from_square(sq("a1")) | Bitboard::from_square(sq("b1"));
        let b = Bitboard::from_square(sq("b1"));
        assert_eq!(a & b, b);
        assert_eq!((a & !b).first(), Some(sq("a1")));
        assert_eq!((!Bitboard::EMPTY).count(), 64);
    }
}
