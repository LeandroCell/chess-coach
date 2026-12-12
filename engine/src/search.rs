//! Search: which move to play.
//!
//! - **Negamax with alpha-beta:** look ahead `depth` plies; a line that is already worse
//!   than an alternative found earlier (outside the alpha-beta window) is cut off. Scores
//!   are always from the side to move, so the opponent's best is the negative of ours.
//! - **Quiescence search:** at depth 0, keep playing captures (and promotions) until the
//!   position is quiet, so the evaluation is never taken in the middle of an exchange.
//! - **Move ordering:** captures first, most valuable victim by least valuable attacker
//!   (MVV-LVA), and at the root the best move of the previous iteration. Good ordering
//!   makes alpha-beta cut off much earlier.
//! - **Iterative deepening:** search depth 1, 2, 3, ... until the time or depth limit; the
//!   best move of the last finished depth is played. A depth cut short is thrown away.
//!
//! Not yet: transposition table, repetition detection, smarter time use (roadmap).

use std::fmt;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

use crate::board::Board;
use crate::eval::{evaluate, piece_value};
use crate::movegen::legal_moves;
use crate::moves::{Move, MoveKind};
use crate::types::{Color, PieceKind};

/// Score of being mated right now; mate in n plies scores `MATE - n` for the winner.
pub const MATE: i32 = 30_000;
const MAX_DEPTH: u32 = 64;
/// Answer a little before the clock runs out (process and pipe latency).
const MOVE_OVERHEAD: Duration = Duration::from_millis(30);

/// Limits from the UCI `go` command. Everything unset with `infinite` false means "think
/// until stopped", like `go infinite`.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Limits {
    pub depth: Option<u32>,
    pub nodes: Option<u64>,
    pub movetime: Option<Duration>,
    pub wtime: Option<Duration>,
    pub btime: Option<Duration>,
    pub winc: Option<Duration>,
    pub binc: Option<Duration>,
    pub movestogo: Option<u32>,
    pub infinite: bool,
}

impl Limits {
    /// Parses the words after `go`; unknown words and bad numbers are skipped.
    pub fn parse(words: &[&str]) -> Limits {
        let mut limits = Limits::default();
        let mut iter = words.iter();
        while let Some(&word) = iter.next() {
            let mut number = || iter.next().and_then(|w| w.parse::<u64>().ok());
            let ms = |n: Option<u64>| n.map(Duration::from_millis);
            match word {
                "depth" => limits.depth = number().map(|n| n.min(MAX_DEPTH as u64) as u32),
                "nodes" => limits.nodes = number(),
                "movetime" => limits.movetime = ms(number()),
                "wtime" => limits.wtime = ms(number()),
                "btime" => limits.btime = ms(number()),
                "winc" => limits.winc = ms(number()),
                "binc" => limits.binc = ms(number()),
                "movestogo" => limits.movestogo = number().map(|n| n as u32),
                "infinite" => limits.infinite = true,
                _ => {}
            }
        }
        limits
    }

    /// How long to think. With a clock: the remaining time spread over the moves to go
    /// (30 if unknown) plus half the increment, never more than half the clock.
    pub fn time_budget(&self, side: Color) -> Option<Duration> {
        if self.infinite {
            return None;
        }
        if let Some(movetime) = self.movetime {
            return Some(
                movetime
                    .saturating_sub(MOVE_OVERHEAD)
                    .max(Duration::from_millis(1)),
            );
        }
        let (time, inc) = match side {
            Color::White => (self.wtime?, self.winc.unwrap_or_default()),
            Color::Black => (self.btime?, self.binc.unwrap_or_default()),
        };
        let moves_left = self.movestogo.unwrap_or(30).max(1);
        let budget = (time / moves_left + inc / 2).min(time / 2);
        Some(
            budget
                .saturating_sub(MOVE_OVERHEAD)
                .max(Duration::from_millis(1)),
        )
    }
}

/// Progress after each finished depth, printed as a UCI `info` line.
#[derive(Clone, Debug)]
pub struct Report {
    pub depth: u32,
    pub score: i32,
    pub nodes: u64,
    pub elapsed: Duration,
    pub best: Move,
}

impl fmt::Display for Report {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        let millis = self.elapsed.as_millis().max(1) as u64;
        write!(f, "info depth {} score ", self.depth)?;
        if self.score.abs() > MATE - 1000 {
            // Mate in n moves (not plies), negative when we get mated.
            let plies = MATE - self.score.abs();
            let moves = (plies + 1) / 2;
            write!(f, "mate {}", if self.score > 0 { moves } else { -moves })?;
        } else {
            write!(f, "cp {}", self.score)?;
        }
        write!(
            f,
            " nodes {} nps {} time {} pv {}",
            self.nodes,
            self.nodes * 1000 / millis,
            millis,
            self.best
        )
    }
}

struct Searcher<'a> {
    stop: &'a AtomicBool,
    deadline: Option<Instant>,
    node_limit: Option<u64>,
    nodes: u64,
    aborted: bool,
}

impl Searcher<'_> {
    /// Checks the stop flag, clock and node limit (the clock only every 1024 nodes).
    fn out_of_time(&mut self) -> bool {
        if self.aborted {
            return true;
        }
        let over_nodes = self.node_limit.is_some_and(|limit| self.nodes >= limit);
        let over_time =
            self.nodes.is_multiple_of(1024) && self.deadline.is_some_and(|d| Instant::now() >= d);
        if over_nodes || over_time || self.stop.load(Ordering::Relaxed) {
            self.aborted = true;
        }
        self.aborted
    }

    fn negamax(&mut self, board: &Board, depth: u32, ply: i32, mut alpha: i32, beta: i32) -> i32 {
        if self.out_of_time() {
            return 0;
        }
        if depth == 0 {
            return self.quiesce(board, ply, alpha, beta);
        }
        self.nodes += 1;
        let mut moves = legal_moves(board);
        if moves.is_empty() {
            // Checkmate (prefer the quickest mate) or stalemate.
            return if board.in_check() { -MATE + ply } else { 0 };
        }
        if board.halfmove_clock() >= 100 {
            return 0; // fifty-move rule
        }
        order_moves(board, &mut moves, None);
        for mv in moves {
            let score = -self.negamax(&board.make_move(mv), depth - 1, ply + 1, -beta, -alpha);
            if self.aborted {
                return 0;
            }
            if score >= beta {
                return beta; // the opponent will avoid this line: cut off
            }
            alpha = alpha.max(score);
        }
        alpha
    }

    /// Only captures and promotions, until the position is quiet. The side to move may
    /// also "stand pat" (decline all captures) and take the static evaluation, except in
    /// check, where every evasion is searched.
    fn quiesce(&mut self, board: &Board, ply: i32, mut alpha: i32, beta: i32) -> i32 {
        if self.out_of_time() {
            return 0;
        }
        self.nodes += 1;
        let in_check = board.in_check();
        let mut moves = legal_moves(board);
        if moves.is_empty() {
            return if in_check { -MATE + ply } else { 0 };
        }
        if !in_check {
            let stand_pat = evaluate(board);
            if stand_pat >= beta {
                return beta;
            }
            alpha = alpha.max(stand_pat);
            moves.retain(|&mv| is_noisy(board, mv));
        }
        order_moves(board, &mut moves, None);
        for mv in moves {
            let score = -self.quiesce(&board.make_move(mv), ply + 1, -beta, -alpha);
            if self.aborted {
                return 0;
            }
            if score >= beta {
                return beta;
            }
            alpha = alpha.max(score);
        }
        alpha
    }
}

fn is_noisy(board: &Board, mv: Move) -> bool {
    mv.promotion.is_some()
        || mv.kind == MoveKind::EnPassant
        || board
            .occupied_by(board.side_to_move().opponent())
            .contains(mv.to)
}

/// Sort key, higher first: the previous best move, then captures by MVV-LVA and
/// promotions, then quiet moves.
fn order_moves(board: &Board, moves: &mut [Move], first: Option<Move>) {
    let key = |mv: &Move| -> i32 {
        if Some(*mv) == first {
            return i32::MAX;
        }
        let mut key = 0;
        if let Some(piece) = mv.promotion {
            key += 10_000 + piece_value(piece);
        }
        let victim = match mv.kind {
            MoveKind::EnPassant => Some(PieceKind::Pawn),
            _ => board.piece_at(mv.to).map(|p| p.kind),
        };
        if let Some(victim) = victim {
            let attacker = board.piece_at(mv.from).map_or(0, |p| piece_value(p.kind));
            key += 20_000 + piece_value(victim) * 10 - attacker / 10;
        }
        key
    };
    moves.sort_by_key(|mv| std::cmp::Reverse(key(mv)));
}

/// Finds a move within the limits. Calls `report` after each finished depth. Returns
/// None only without legal moves; if stopped before depth 1 finishes, the first move.
pub fn search(
    board: &Board,
    limits: &Limits,
    stop: &AtomicBool,
    report: &mut dyn FnMut(&Report),
) -> Option<Move> {
    let start = Instant::now();
    let mut root_moves = legal_moves(board);
    let mut best = *root_moves.first()?;
    if root_moves.len() == 1 {
        return Some(best); // forced: no need to think
    }
    let mut searcher = Searcher {
        stop,
        deadline: limits.time_budget(board.side_to_move()).map(|t| start + t),
        node_limit: limits.nodes,
        nodes: 0,
        aborted: false,
    };
    let max_depth = limits.depth.unwrap_or(MAX_DEPTH).max(1);
    for depth in 1..=max_depth {
        order_moves(board, &mut root_moves, Some(best));
        let (mut alpha, beta) = (-MATE - 1, MATE + 1);
        let mut depth_best = None;
        for &mv in &root_moves {
            let score = -searcher.negamax(&board.make_move(mv), depth - 1, 1, -beta, -alpha);
            if searcher.aborted {
                break;
            }
            if score > alpha {
                alpha = score;
                depth_best = Some(mv);
            }
        }
        if searcher.aborted {
            break; // an unfinished depth is not trusted
        }
        if let Some(mv) = depth_best {
            best = mv;
        }
        report(&Report {
            depth,
            score: alpha,
            nodes: searcher.nodes,
            elapsed: start.elapsed(),
            best,
        });
        if alpha.abs() > MATE - 1000 && depth as i32 > MATE - alpha.abs() {
            break; // a forced mate was found and fully searched
        }
    }
    Some(best)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn best(fen: &str, depth: u32) -> (String, Vec<Report>) {
        let board = Board::from_fen(fen).unwrap();
        let limits = Limits {
            depth: Some(depth),
            ..Limits::default()
        };
        let mut reports = Vec::new();
        let mv = search(&board, &limits, &AtomicBool::new(false), &mut |r| {
            reports.push(r.clone())
        });
        (mv.unwrap().to_string(), reports)
    }

    #[test]
    fn takes_a_hanging_queen() {
        let fen = "rnb1kbnr/pppp1ppp/8/4p3/4P2q/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3";
        assert_eq!(best(fen, 2).0, "f3h4");
    }

    #[test]
    fn finds_mate_in_one_and_reports_it() {
        let (mv, reports) = best("6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", 3);
        assert_eq!(mv, "a1a8");
        assert!(reports.last().unwrap().to_string().contains("score mate 1"));
    }

    #[test]
    fn finds_mate_in_two() {
        // Rook ladder: Ra7 (or Rb7) cuts the king off, the other rook mates next move.
        // Checked with python-chess: no mate in one, mate in two only by these two moves.
        let fen = "7k/8/8/8/8/8/R7/1R4K1 w - - 0 1";
        let (mv, reports) = best(fen, 4);
        assert!(mv == "a2a7" || mv == "b1b7", "{mv}");
        assert!(reports.last().unwrap().to_string().contains("score mate 2"));
    }

    #[test]
    fn quiescence_avoids_a_poisoned_capture() {
        // Taking the defended pawn on d5 with the queen loses the queen to the e6 pawn.
        let fen = "4k3/8/4p3/3p4/8/8/8/3QK3 w - - 0 1";
        assert_ne!(best(fen, 1).0, "d1d5");
    }

    #[test]
    fn stop_and_node_limits_end_the_search_with_a_legal_move() {
        let board = Board::startpos();
        let stopped = AtomicBool::new(true);
        let mv = search(&board, &Limits::default(), &stopped, &mut |_| {}).unwrap();
        assert!(legal_moves(&board).contains(&mv));
        let limits = Limits {
            nodes: Some(500),
            ..Limits::default()
        };
        let mv = search(&board, &limits, &AtomicBool::new(false), &mut |_| {}).unwrap();
        assert!(legal_moves(&board).contains(&mv));
    }

    #[test]
    fn go_parameters_and_time_budget() {
        let limits = Limits::parse(&["wtime", "60000", "btime", "30000", "winc", "1000", "x"]);
        assert_eq!(limits.wtime, Some(Duration::from_secs(60)));
        assert_eq!(limits.winc, Some(Duration::from_secs(1)));
        // 60 s / 30 + 0.5 s = 2.5 s, minus the overhead.
        assert_eq!(
            limits.time_budget(Color::White),
            Some(Duration::from_millis(2_470))
        );
        assert_eq!(
            limits.time_budget(Color::Black),
            Some(Duration::from_millis(970))
        );
        let fixed = Limits::parse(&["movetime", "100"]);
        assert_eq!(
            fixed.time_budget(Color::Black),
            Some(Duration::from_millis(70))
        );
        assert_eq!(Limits::parse(&["infinite"]).time_budget(Color::White), None);
        assert_eq!(Limits::parse(&["depth", "6"]).depth, Some(6));
    }
}
