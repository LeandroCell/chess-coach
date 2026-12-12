//! A move: from-square, to-square, optional promotion and what kind of move it is.
//!
//! The kind tells `Board::make_move` what to do besides moving the piece: remove the pawn
//! captured en passant, move the rook when castling, or set the en-passant square after a
//! double step. Castling is stored as the king's move (e1g1), as UCI writes it.

use std::fmt;

use crate::types::{PieceKind, Square};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum MoveKind {
    /// Any move without side effects, captures and promotions included.
    Normal,
    /// Pawn two squares forward; sets the en-passant square.
    DoublePush,
    /// Pawn captures the pawn that just double-stepped past it.
    EnPassant,
    /// King two squares sideways; the rook jumps over it.
    Castle,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub struct Move {
    pub from: Square,
    pub to: Square,
    pub promotion: Option<PieceKind>,
    pub kind: MoveKind,
}

impl Move {
    pub const fn new(from: Square, to: Square, kind: MoveKind) -> Move {
        Move {
            from,
            to,
            promotion: None,
            kind,
        }
    }

    pub const fn promotion(from: Square, to: Square, piece: PieceKind) -> Move {
        Move {
            from,
            to,
            promotion: Some(piece),
            kind: MoveKind::Normal,
        }
    }
}

/// UCI notation: "e2e4", "e7e8q", castling as the king's move "e1g1".
impl fmt::Display for Move {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        write!(f, "{}{}", self.from, self.to)?;
        if let Some(piece) = self.promotion {
            write!(f, "{}", piece.letter())?;
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sq(text: &str) -> Square {
        Square::parse(text).unwrap()
    }

    #[test]
    fn moves_print_in_uci_notation() {
        assert_eq!(
            Move::new(sq("e2"), sq("e4"), MoveKind::DoublePush).to_string(),
            "e2e4"
        );
        assert_eq!(
            Move::promotion(sq("e7"), sq("e8"), PieceKind::Queen).to_string(),
            "e7e8q"
        );
    }
}
