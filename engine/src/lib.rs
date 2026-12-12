//! Own chess engine for the chess coach. Talks UCI only (see `main.rs`).
//!
//! The library holds everything the binary needs, so tests can call it directly.
//! Modules so far: basic types, bitboards, attack sets, the board with its FEN parser and
//! `make_move`, legal move generation (checked by perft in `tests/perft.rs`).
//! `eval` scores a position, `search` picks a move (alpha-beta), `uci` speaks the protocol.

pub mod attacks;
pub mod bitboard;
pub mod board;
pub mod eval;
pub mod movegen;
pub mod moves;
pub mod search;
pub mod tt;
pub mod types;
pub mod uci;
pub mod zobrist;

/// Engine name as reported to UCI GUIs (`id name ...`).
pub const NAME: &str = "Chess Coach Engine";

/// Engine author as reported to UCI GUIs (`id author ...`).
pub const AUTHOR: &str = "Leandro";

/// Name and version, e.g. "Chess Coach Engine 0.1.0".
pub fn full_name() -> String {
    format!("{NAME} {}", env!("CARGO_PKG_VERSION"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn full_name_contains_the_crate_version() {
        assert_eq!(
            full_name(),
            format!("Chess Coach Engine {}", env!("CARGO_PKG_VERSION"))
        );
    }
}
