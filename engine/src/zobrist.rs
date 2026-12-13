//! Zobrist hashing: one random 64-bit key per (piece, square), per castling-rights set, per
//! en-passant file and for "Black to move". A position's hash is the XOR of the keys of
//! everything in it. XOR undoes itself, so a move updates the hash with a few XORs instead
//! of recomputing it. Equal positions get equal hashes; different positions collide only
//! by (very unlikely) chance. Used for repetition detection and the transposition table.

use crate::board::Board;
use crate::types::{Color, Piece, PieceKind, Square};

/// SplitMix64: a small, well-known pseudo-random generator. Fixed seed, so the keys are
/// the same in every build (needed for reproducible tests, not for security).
const fn splitmix(state: u64) -> (u64, u64) {
    let state = state.wrapping_add(0x9E37_79B9_7F4A_7C15);
    let mut z = state;
    z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
    z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
    (state, z ^ (z >> 31))
}

struct Keys {
    pieces: [[u64; 64]; 12],
    castling: [u64; 16],
    en_passant_file: [u64; 8],
    black_to_move: u64,
}

const fn make_keys() -> Keys {
    let mut keys = Keys {
        pieces: [[0; 64]; 12],
        castling: [0; 16],
        en_passant_file: [0; 8],
        black_to_move: 0,
    };
    let mut state = 0x00C0_FFEE_u64;
    let mut piece = 0;
    while piece < 12 {
        let mut square = 0;
        while square < 64 {
            let (next, key) = splitmix(state);
            state = next;
            keys.pieces[piece][square] = key;
            square += 1;
        }
        piece += 1;
    }
    let mut i = 0;
    while i < 16 {
        let (next, key) = splitmix(state);
        state = next;
        keys.castling[i] = key;
        i += 1;
    }
    let mut file = 0;
    while file < 8 {
        let (next, key) = splitmix(state);
        state = next;
        keys.en_passant_file[file] = key;
        file += 1;
    }
    keys.black_to_move = splitmix(state).1;
    keys
}

static KEYS: Keys = make_keys();

pub fn piece_key(piece: Piece, square: Square) -> u64 {
    KEYS.pieces[piece.color.index() * 6 + piece.kind.index()][square.index()]
}

/// Keys for everything besides the pieces: side to move, castling rights, en passant.
pub fn state_key(board: &Board) -> u64 {
    let mut key = KEYS.castling[board.castling().bits() as usize];
    if board.side_to_move() == Color::Black {
        key ^= KEYS.black_to_move;
    }
    if let Some(square) = board.en_passant() {
        key ^= KEYS.en_passant_file[square.file() as usize];
    }
    key
}

/// The hash computed from scratch (the board keeps it up to date incrementally).
pub fn compute(board: &Board) -> u64 {
    let mut hash = state_key(board);
    for color in Color::ALL {
        for kind in PieceKind::ALL {
            for square in board.pieces_of(color, kind) {
                hash ^= piece_key(Piece::new(color, kind), square);
            }
        }
    }
    hash
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::board::START_FEN;
    use crate::movegen::legal_moves;

    /// Walks every line to `depth` and compares the incremental hash with a fresh one.
    fn check_tree(board: &Board, depth: u32) {
        assert_eq!(board.hash(), compute(board), "{}", board.to_fen());
        if depth > 0 {
            for mv in legal_moves(board) {
                check_tree(&board.make_move(mv), depth - 1);
            }
        }
    }

    #[test]
    fn incremental_hash_matches_a_fresh_one() {
        for fen in [
            START_FEN,
            "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1",
            "8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1",
            "r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1",
        ] {
            check_tree(&Board::from_fen(fen).unwrap(), 3);
        }
    }

    #[test]
    fn null_move_keeps_the_hash_consistent() {
        let board = Board::from_fen("rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3")
            .unwrap();
        let passed = board.make_null_move();
        assert_eq!(passed.hash(), compute(&passed));
        assert_ne!(passed.side_to_move(), board.side_to_move());
        assert_eq!(passed.en_passant(), None);
        // Passing twice gives the same position, minus the en-passant square.
        let twice = passed.make_null_move();
        assert_eq!(twice.hash(), compute(&twice));
        let startpos = Board::startpos();
        assert_eq!(
            startpos.make_null_move().make_null_move().hash(),
            startpos.hash()
        );
    }

    #[test]
    fn transpositions_share_a_hash() {
        let play = |moves: &[&str]| {
            moves.iter().fold(Board::startpos(), |board, text| {
                board.make_move(crate::movegen::parse_uci(&board, text).unwrap())
            })
        };
        let a = play(&["g1f3", "g8f6", "b1c3", "b8c6"]);
        let b = play(&["b1c3", "b8c6", "g1f3", "g8f6"]);
        assert_eq!(a.hash(), b.hash());
        assert_ne!(a.hash(), Board::startpos().hash());
        let c = play(&["g1f3", "g8f6", "f3g1", "f6g8"]); // back to the start position
        assert_eq!(c.hash(), Board::startpos().hash());
    }
}
