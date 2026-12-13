//! The position: where the pieces stand plus the state FEN carries (side to move,
//! castling rights, en-passant square, move counters).
//!
//! Pieces are stored as bitboards only: one per piece kind and one per colour.
//! "White knights" is `pieces[Knight] & colors[White]`. Move generation works on these
//! sets directly; `piece_at` answers "what stands on e4?" by asking each set.

use std::fmt;

use crate::attacks::{bishop_attacks, king_attacks, knight_attacks, pawn_attacks, rook_attacks};
use crate::bitboard::Bitboard;
use crate::moves::{Move, MoveKind};
use crate::types::{Color, Piece, PieceKind, Square};
use crate::zobrist;

/// FEN of the initial position.
pub const START_FEN: &str = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

/// Which castling moves are still allowed (not whether they are legal right now).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash)]
pub struct CastlingRights(u8);

impl CastlingRights {
    pub const WHITE_KINGSIDE: CastlingRights = CastlingRights(1);
    pub const WHITE_QUEENSIDE: CastlingRights = CastlingRights(2);
    pub const BLACK_KINGSIDE: CastlingRights = CastlingRights(4);
    pub const BLACK_QUEENSIDE: CastlingRights = CastlingRights(8);
    pub const NONE: CastlingRights = CastlingRights(0);

    /// The four rights with their FEN letters, in FEN order.
    const LETTERS: [(char, CastlingRights); 4] = [
        ('K', CastlingRights::WHITE_KINGSIDE),
        ('Q', CastlingRights::WHITE_QUEENSIDE),
        ('k', CastlingRights::BLACK_KINGSIDE),
        ('q', CastlingRights::BLACK_QUEENSIDE),
    ];

    pub const fn has(self, right: CastlingRights) -> bool {
        self.0 & right.0 == right.0
    }

    pub const fn with(self, right: CastlingRights) -> CastlingRights {
        CastlingRights(self.0 | right.0)
    }

    /// The rights as a number 0..16 (for the Zobrist keys).
    pub const fn bits(self) -> u8 {
        self.0
    }

    pub const fn without(self, rights: CastlingRights) -> CastlingRights {
        CastlingRights(self.0 & !rights.0)
    }

    /// Rights lost when a piece moves from or to this square: the king's start square
    /// costs both rights of that side, a rook's corner square the one on its side.
    const fn lost_by(square: Square) -> CastlingRights {
        match square.index() {
            0 => CastlingRights::WHITE_QUEENSIDE,
            4 => CastlingRights(1 | 2),
            7 => CastlingRights::WHITE_KINGSIDE,
            56 => CastlingRights::BLACK_QUEENSIDE,
            60 => CastlingRights(4 | 8),
            63 => CastlingRights::BLACK_KINGSIDE,
            _ => CastlingRights::NONE,
        }
    }

    /// FEN field: "KQkq", "Kq", or "-" for none.
    fn parse(text: &str) -> Result<CastlingRights, FenError> {
        let invalid = || FenError::Castling(text.to_string());
        if text == "-" {
            return Ok(CastlingRights::NONE);
        }
        let mut rights = CastlingRights::NONE;
        let mut letters = text.chars();
        // Letters must come in FEN order (K, Q, k, q), each at most once.
        let mut next = letters.next();
        for (letter, right) in CastlingRights::LETTERS {
            if next == Some(letter) {
                rights = rights.with(right);
                next = letters.next();
            }
        }
        if next.is_some() || text.is_empty() {
            return Err(invalid());
        }
        Ok(rights)
    }
}

impl fmt::Display for CastlingRights {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        if *self == CastlingRights::NONE {
            return write!(f, "-");
        }
        for (letter, right) in CastlingRights::LETTERS {
            if self.has(right) {
                write!(f, "{letter}")?;
            }
        }
        Ok(())
    }
}

/// Why a FEN string was rejected.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum FenError {
    /// Fewer than four or more than six space-separated fields.
    FieldCount(usize),
    /// The piece placement is malformed (wrong rank count, rank length, unknown letter).
    Placement(String),
    SideToMove(String),
    Castling(String),
    EnPassant(String),
    /// Halfmove clock or fullmove number is not a valid number.
    Counter(String),
    /// Each side needs exactly one king.
    KingCount(Color, u32),
    /// A pawn on the first or eighth rank.
    PawnOnBackRank(Square),
}

impl fmt::Display for FenError {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        match self {
            FenError::FieldCount(n) => write!(f, "expected 4 to 6 fields, got {n}"),
            FenError::Placement(why) => write!(f, "bad piece placement: {why}"),
            FenError::SideToMove(s) => write!(f, "side to move must be 'w' or 'b', got '{s}'"),
            FenError::Castling(s) => write!(f, "bad castling rights '{s}'"),
            FenError::EnPassant(s) => write!(f, "bad en-passant square '{s}'"),
            FenError::Counter(s) => write!(f, "bad move counter '{s}'"),
            FenError::KingCount(color, n) => write!(f, "{color:?} has {n} kings, needs 1"),
            FenError::PawnOnBackRank(sq) => write!(f, "pawn on back rank at {sq}"),
        }
    }
}

impl std::error::Error for FenError {}

/// A chess position. Small enough (about 90 bytes) to copy for every move: `make_move`
/// returns a new board, so taking a move back is just keeping the old one.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub struct Board {
    /// Squares per piece kind, both colours together (index: `PieceKind::index`).
    pieces: [Bitboard; 6],
    /// Squares per colour, all kinds together (index: `Color::index`).
    colors: [Bitboard; 2],
    side_to_move: Color,
    castling: CastlingRights,
    /// Square a pawn just skipped over with a double step, as in FEN.
    en_passant: Option<Square>,
    /// Half-moves since the last capture or pawn move (fifty-move rule).
    halfmove_clock: u32,
    /// Starts at 1, goes up after each Black move.
    fullmove_number: u32,
    /// Zobrist hash of everything above but the move counters, kept up to date by `put`,
    /// `remove` and `make_move` (see `zobrist.rs`).
    hash: u64,
}

impl Board {
    pub fn startpos() -> Board {
        Board::from_fen(START_FEN).expect("start FEN is valid")
    }

    /// Reads a position in Forsyth–Edwards Notation.
    ///
    /// The move counters may be left out (some tools send only four fields);
    /// they then default to 0 and 1.
    pub fn from_fen(fen: &str) -> Result<Board, FenError> {
        let fields: Vec<&str> = fen.split_whitespace().collect();
        if !(4..=6).contains(&fields.len()) {
            return Err(FenError::FieldCount(fields.len()));
        }
        let mut board = Board {
            pieces: [Bitboard::EMPTY; 6],
            colors: [Bitboard::EMPTY; 2],
            side_to_move: Color::White,
            castling: CastlingRights::NONE,
            en_passant: None,
            halfmove_clock: 0,
            fullmove_number: 1,
            hash: 0,
        };
        board.parse_placement(fields[0])?;
        board.side_to_move = match fields[1] {
            "w" => Color::White,
            "b" => Color::Black,
            other => return Err(FenError::SideToMove(other.to_string())),
        };
        board.castling = CastlingRights::parse(fields[2])?;
        board.en_passant = parse_en_passant(fields[3], board.side_to_move)?;
        if let Some(text) = fields.get(4) {
            board.halfmove_clock = text
                .parse()
                .map_err(|_| FenError::Counter(text.to_string()))?;
        }
        if let Some(text) = fields.get(5) {
            board.fullmove_number = match text.parse() {
                Ok(n) if n >= 1 => n,
                _ => return Err(FenError::Counter(text.to_string())),
            };
        }
        board.check_sanity()?;
        board.hash ^= zobrist::state_key(&board); // the pieces were hashed by `put`
        Ok(board)
    }

    /// First FEN field, read from the eighth rank down to the first, a-file to h-file.
    fn parse_placement(&mut self, placement: &str) -> Result<(), FenError> {
        let ranks: Vec<&str> = placement.split('/').collect();
        if ranks.len() != 8 {
            return Err(FenError::Placement(format!(
                "{} ranks, need 8",
                ranks.len()
            )));
        }
        for (row, text) in ranks.iter().enumerate() {
            let rank = 7 - row as u8;
            // Counts on past the h-file, so an over-long rank is reported with its length.
            let mut file: u32 = 0;
            for c in text.chars() {
                if let Some(empty) = c.to_digit(10).filter(|d| (1..=8).contains(d)) {
                    file += empty;
                } else if let Some(piece) = Piece::from_char(c) {
                    if file < 8 {
                        self.put(piece, Square::new(file as u8, rank));
                    }
                    file += 1;
                } else {
                    return Err(FenError::Placement(format!("unknown piece '{c}'")));
                }
            }
            if file != 8 {
                return Err(FenError::Placement(format!(
                    "rank {} covers {file} squares, need 8",
                    rank + 1
                )));
            }
        }
        Ok(())
    }

    /// Rules move generation relies on: one king each, no pawns on the back ranks.
    fn check_sanity(&self) -> Result<(), FenError> {
        for color in Color::ALL {
            let kings = self.pieces_of(color, PieceKind::King).count();
            if kings != 1 {
                return Err(FenError::KingCount(color, kings));
            }
        }
        let back_ranks = Bitboard(0xFF00_0000_0000_00FF);
        if let Some(square) = (self.pieces[PieceKind::Pawn.index()] & back_ranks).first() {
            return Err(FenError::PawnOnBackRank(square));
        }
        Ok(())
    }

    /// Writes the position as FEN (always all six fields).
    pub fn to_fen(&self) -> String {
        let mut placement = String::new();
        for rank in (0..8).rev() {
            let mut empty = 0;
            for file in 0..8 {
                match self.piece_at(Square::new(file, rank)) {
                    Some(piece) => {
                        if empty > 0 {
                            placement.push_str(&empty.to_string());
                            empty = 0;
                        }
                        placement.push(piece.to_char());
                    }
                    None => empty += 1,
                }
            }
            if empty > 0 {
                placement.push_str(&empty.to_string());
            }
            if rank > 0 {
                placement.push('/');
            }
        }
        let side = match self.side_to_move {
            Color::White => 'w',
            Color::Black => 'b',
        };
        let en_passant = self
            .en_passant
            .map_or_else(|| "-".to_string(), |sq| sq.to_string());
        format!(
            "{placement} {side} {} {en_passant} {} {}",
            self.castling, self.halfmove_clock, self.fullmove_number
        )
    }

    fn put(&mut self, piece: Piece, square: Square) {
        self.hash ^= zobrist::piece_key(piece, square);
        let bit = Bitboard::from_square(square);
        self.pieces[piece.kind.index()] |= bit;
        self.colors[piece.color.index()] |= bit;
    }

    fn remove(&mut self, square: Square) {
        if let Some(piece) = self.piece_at(square) {
            self.hash ^= zobrist::piece_key(piece, square);
        }
        let keep = !Bitboard::from_square(square);
        for set in self.pieces.iter_mut().chain(self.colors.iter_mut()) {
            *set &= keep;
        }
    }

    /// Plays a move and returns the new position. The move must come from this
    /// position's move generator (`movegen::legal_moves`); it is not checked again.
    pub fn make_move(&self, mv: Move) -> Board {
        let mut next = *self;
        next.hash ^= zobrist::state_key(self); // state keys are swapped in again at the end
        let us = self.side_to_move;
        let piece = self
            .piece_at(mv.from)
            .expect("a move starts on an occupied square");
        let capture = self.colors[us.opponent().index()].contains(mv.to);

        next.remove(mv.from);
        next.remove(mv.to);
        next.put(Piece::new(us, mv.promotion.unwrap_or(piece.kind)), mv.to);

        match mv.kind {
            MoveKind::EnPassant => {
                // The captured pawn stands beside the moving pawn, not on the target square.
                next.remove(Square::new(mv.to.file(), mv.from.rank()));
            }
            MoveKind::Castle => {
                let rank = mv.from.rank();
                let (rook_from, rook_to) = if mv.to.file() == 6 { (7, 5) } else { (0, 3) };
                next.remove(Square::new(rook_from, rank));
                next.put(Piece::new(us, PieceKind::Rook), Square::new(rook_to, rank));
            }
            MoveKind::Normal | MoveKind::DoublePush => {}
        }

        next.en_passant = match mv.kind {
            MoveKind::DoublePush => Some(Square::new(
                mv.from.file(),
                (mv.from.rank() + mv.to.rank()) / 2,
            )),
            _ => None,
        };
        next.castling = self
            .castling
            .without(CastlingRights::lost_by(mv.from))
            .without(CastlingRights::lost_by(mv.to));
        let resets_clock = piece.kind == PieceKind::Pawn || capture;
        next.halfmove_clock = if resets_clock {
            0
        } else {
            self.halfmove_clock + 1
        };
        if us == Color::Black {
            next.fullmove_number += 1;
        }
        next.side_to_move = us.opponent();
        next.hash ^= zobrist::state_key(&next);
        next
    }

    /// Passes the turn without moving (for null-move pruning in the search; not a legal
    /// chess move). Clears en passant and the half-move clock, so repetition detection
    /// never looks back across a null move.
    pub fn make_null_move(&self) -> Board {
        let mut next = *self;
        next.hash ^= zobrist::state_key(self);
        next.en_passant = None;
        next.halfmove_clock = 0;
        next.side_to_move = self.side_to_move.opponent();
        next.hash ^= zobrist::state_key(&next);
        next
    }

    /// Zobrist hash: equal for equal positions (pieces, side to move, castling rights,
    /// en-passant square), whatever the move counters say.
    pub fn hash(&self) -> u64 {
        self.hash
    }

    /// Square of this side's king (FEN parsing guarantees exactly one).
    pub fn king_square(&self, color: Color) -> Square {
        self.pieces_of(color, PieceKind::King)
            .first()
            .expect("each side has a king")
    }

    /// Whether any piece of `by` attacks `square`. Works backwards from the square: a
    /// knight on it would attack exactly the squares knights attack it from, and so on.
    pub fn is_attacked(&self, square: Square, by: Color) -> bool {
        let occupied = self.occupied();
        let diagonal = self.pieces_of(by, PieceKind::Bishop) | self.pieces_of(by, PieceKind::Queen);
        let straight = self.pieces_of(by, PieceKind::Rook) | self.pieces_of(by, PieceKind::Queen);
        !(knight_attacks(square) & self.pieces_of(by, PieceKind::Knight)).is_empty()
            || !(king_attacks(square) & self.pieces_of(by, PieceKind::King)).is_empty()
            // A pawn of `by` attacks the square if a pawn of the other colour on the
            // square would attack the pawn.
            || !(pawn_attacks(by.opponent(), square) & self.pieces_of(by, PieceKind::Pawn))
                .is_empty()
            || !(bishop_attacks(square, occupied) & diagonal).is_empty()
            || !(rook_attacks(square, occupied) & straight).is_empty()
    }

    /// Whether the side to move is in check.
    pub fn in_check(&self) -> bool {
        let us = self.side_to_move;
        self.is_attacked(self.king_square(us), us.opponent())
    }

    /// The piece on a square, if any.
    pub fn piece_at(&self, square: Square) -> Option<Piece> {
        let color = Color::ALL
            .into_iter()
            .find(|c| self.colors[c.index()].contains(square))?;
        let kind = PieceKind::ALL
            .into_iter()
            .find(|k| self.pieces[k.index()].contains(square))?;
        Some(Piece::new(color, kind))
    }

    /// All squares with a piece of this colour and kind.
    pub fn pieces_of(&self, color: Color, kind: PieceKind) -> Bitboard {
        self.pieces[kind.index()] & self.colors[color.index()]
    }

    /// All squares with a piece of this colour.
    pub fn occupied_by(&self, color: Color) -> Bitboard {
        self.colors[color.index()]
    }

    /// All occupied squares.
    pub fn occupied(&self) -> Bitboard {
        self.colors[0] | self.colors[1]
    }

    pub fn side_to_move(&self) -> Color {
        self.side_to_move
    }

    pub fn castling(&self) -> CastlingRights {
        self.castling
    }

    pub fn en_passant(&self) -> Option<Square> {
        self.en_passant
    }

    pub fn halfmove_clock(&self) -> u32 {
        self.halfmove_clock
    }

    pub fn fullmove_number(&self) -> u32 {
        self.fullmove_number
    }
}

/// Fourth FEN field. The square must lie behind a pawn that just made a double step:
/// on rank 6 when White is to move, on rank 3 when Black is.
fn parse_en_passant(text: &str, side_to_move: Color) -> Result<Option<Square>, FenError> {
    if text == "-" {
        return Ok(None);
    }
    let square = Square::parse(text).ok_or_else(|| FenError::EnPassant(text.to_string()))?;
    let expected_rank = match side_to_move {
        Color::White => 5,
        Color::Black => 2,
    };
    if square.rank() != expected_rank {
        return Err(FenError::EnPassant(text.to_string()));
    }
    Ok(Some(square))
}

/// Board diagram for debugging, White at the bottom, '.' for empty squares.
impl fmt::Display for Board {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        for rank in (0..8).rev() {
            write!(f, "{} ", rank + 1)?;
            for file in 0..8 {
                let c = self
                    .piece_at(Square::new(file, rank))
                    .map_or('.', Piece::to_char);
                write!(f, " {c}")?;
            }
            writeln!(f)?;
        }
        writeln!(f, "   a b c d e f g h")?;
        write!(f, "{}", self.to_fen())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sq(text: &str) -> Square {
        Square::parse(text).unwrap()
    }

    /// Standard test positions from the Chess Programming Wiki ("Perft Results"):
    /// start position, "Kiwipete" (position 2), positions 3 and 4.
    const POSITIONS: [&str; 4] = [
        START_FEN,
        "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1",
        "8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1",
        "r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1",
    ];

    #[test]
    fn fen_round_trips() {
        for fen in POSITIONS {
            assert_eq!(Board::from_fen(fen).unwrap().to_fen(), fen);
        }
        let ep = "rnbqkbnr/1pp1pppp/p7/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3";
        assert_eq!(Board::from_fen(ep).unwrap().to_fen(), ep);
    }

    #[test]
    fn start_position_has_the_pieces_in_place() {
        let board = Board::startpos();
        assert_eq!(board.occupied().count(), 32);
        assert_eq!(board.occupied_by(Color::White).count(), 16);
        assert_eq!(
            board.piece_at(sq("e1")),
            Some(Piece::new(Color::White, PieceKind::King))
        );
        assert_eq!(
            board.piece_at(sq("d8")),
            Some(Piece::new(Color::Black, PieceKind::Queen))
        );
        assert_eq!(board.piece_at(sq("e4")), None);
        assert_eq!(board.pieces_of(Color::Black, PieceKind::Pawn).count(), 8);
        assert_eq!(board.side_to_move(), Color::White);
        assert!(board.castling().has(CastlingRights::BLACK_QUEENSIDE));
        assert_eq!(board.en_passant(), None);
        assert_eq!((board.halfmove_clock(), board.fullmove_number()), (0, 1));
    }

    #[test]
    fn state_fields_are_read() {
        let board = Board::from_fen("rnbqkbnr/1pp1pppp/p7/3pP3/8/8/PPPP1PPP/RNBQKBNR w Kq d6 4 17")
            .unwrap();
        assert_eq!(board.en_passant(), Some(sq("d6")));
        assert!(board.castling().has(CastlingRights::WHITE_KINGSIDE));
        assert!(!board.castling().has(CastlingRights::WHITE_QUEENSIDE));
        assert_eq!(board.castling().to_string(), "Kq");
        assert_eq!((board.halfmove_clock(), board.fullmove_number()), (4, 17));
    }

    #[test]
    fn move_counters_may_be_left_out() {
        let board = Board::from_fen("4k3/8/8/8/8/8/8/4K3 b - -").unwrap();
        assert_eq!(board.side_to_move(), Color::Black);
        assert_eq!(board.to_fen(), "4k3/8/8/8/8/8/8/4K3 b - - 0 1");
    }

    #[test]
    fn broken_fens_are_rejected_with_a_reason() {
        let cases = [
            ("", FenError::FieldCount(0)),
            ("8/8/8/8/8/8/8/8 w", FenError::FieldCount(2)),
            (
                "4k3/8/8/8/8/8/4K3 w - - 0 1",
                FenError::Placement("7 ranks, need 8".into()),
            ),
            (
                "4k3/8/8/8/8/8/8/4K4 w - - 0 1",
                FenError::Placement("rank 1 covers 9 squares, need 8".into()),
            ),
            (
                "4k3/8/8/8/8/8/8/4K2 w - - 0 1",
                FenError::Placement("rank 1 covers 7 squares, need 8".into()),
            ),
            (
                "4k3/8/8/8/8/8/8/4K3p w - - 0 1",
                FenError::Placement("rank 1 covers 9 squares, need 8".into()),
            ),
            (
                "4k3/8/8/8/8/8/8/4X3 w - - 0 1",
                FenError::Placement("unknown piece 'X'".into()),
            ),
            (
                "4k3/8/8/8/8/8/8/4K3 x - - 0 1",
                FenError::SideToMove("x".into()),
            ),
            (
                "4k3/8/8/8/8/8/8/4K3 w QK - 0 1",
                FenError::Castling("QK".into()),
            ),
            (
                "4k3/8/8/8/8/8/8/4K3 w KK - 0 1",
                FenError::Castling("KK".into()),
            ),
            (
                "4k3/8/8/8/8/8/8/4K3 w - e3 0 1",
                FenError::EnPassant("e3".into()),
            ),
            (
                "4k3/8/8/8/8/8/8/4K3 w - - x 1",
                FenError::Counter("x".into()),
            ),
            (
                "4k3/8/8/8/8/8/8/4K3 w - - 0 0",
                FenError::Counter("0".into()),
            ),
            (
                "8/8/8/8/8/8/8/4K3 w - - 0 1",
                FenError::KingCount(Color::Black, 0),
            ),
            (
                "4k3/8/8/8/8/8/8/4K2P w - - 0 1",
                FenError::PawnOnBackRank(sq("h1")),
            ),
        ];
        for (fen, error) in cases {
            assert_eq!(Board::from_fen(fen), Err(error), "{fen}");
        }
    }

    #[test]
    fn display_draws_the_board() {
        let text = Board::startpos().to_string();
        assert!(text.starts_with("8  r n b q k b n r\n"));
        assert!(text.contains("1  R N B Q K B N R\n   a b c d e f g h\n"));
    }
}
