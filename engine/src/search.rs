//! Search: which move to play.
//!
//! - **Negamax with alpha-beta:** look ahead `depth` plies; a line that is already worse
//!   than an alternative found earlier (outside the alpha-beta window) is cut off. Scores
//!   are always from the side to move, so the opponent's best is the negative of ours.
//! - **Quiescence search:** at depth 0, keep playing captures (and promotions) until the
//!   position is quiet, so the evaluation is never taken in the middle of an exchange.
//! - **Move ordering:** the move from the transposition table first, then captures, most
//!   valuable victim by least valuable attacker (MVV-LVA), then two "killer" quiet moves
//!   per ply (they caused a cutoff in a sibling position) and the other quiet moves by
//!   their history score (how often and how deep they caused cutoffs). Good ordering
//!   makes alpha-beta cut off much earlier.
//! - **Principal variation search:** after the first move, the others are only tested
//!   with a null window ("is it better than alpha?") and searched fully when they are.
//! - **Null-move pruning:** if passing the turn still keeps the score above beta in a
//!   shallower search, the position is good enough: cut off. Not in check and not with
//!   only pawns left (zugzwang, where passing would be better than any move).
//! - **Late move reductions:** quiet moves late in the ordering are searched one ply
//!   shallower first, and again at full depth if they turn out good.
//! - **Iterative deepening:** search depth 1, 2, 3, ... until the time or depth limit; the
//!   best move of the last finished depth is played. A depth cut short is thrown away.
//!   With a clock, no new depth starts after half the budget: it would rarely finish.
//! - **Transposition table** (`tt.rs`): scores and best moves of positions searched
//!   before, reused across move orders, depths and moves of the game.
//! - **Repetitions:** a position that already occurred (in the game or on the current
//!   line) since the last capture or pawn move counts as a draw, so the engine neither
//!   walks into a repetition when winning nor misses one when losing.

use std::fmt;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

use crate::board::Board;
use crate::eval::{evaluate, piece_value};
use crate::movegen::legal_moves;
use crate::moves::{Move, MoveKind};
use crate::tt::{Bound, Entry, Table, score_from_table, score_to_table};
use crate::types::{Color, PieceKind};

/// Score of being mated right now; mate in n plies scores `MATE - n` for the winner.
pub const MATE: i32 = 30_000;
const MAX_DEPTH: u32 = 64;
/// Killer moves are kept per ply up to here (null moves and quiescence never get deeper
/// in practice; deeper plies simply have none).
const MAX_PLY: usize = 128;
/// Quiet moves get their history score capped below the killers.
const HISTORY_MAX: i32 = 7_000;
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

    /// After this much time no new depth is started (half the budget). Only with a clock:
    /// `movetime` asks for a fixed time, depth and node limits for a fixed amount of work.
    pub fn soft_limit(&self, side: Color) -> Option<Duration> {
        if self.movetime.is_some() {
            return None;
        }
        self.time_budget(side).map(|budget| budget / 2)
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
    table: &'a mut Table,
    deadline: Option<Instant>,
    node_limit: Option<u64>,
    nodes: u64,
    aborted: bool,
    /// Hashes of the game so far and of the current line, the parent position last.
    path: Vec<u64>,
    /// Two quiet moves per ply that caused a cutoff, newest first.
    killers: Vec<[Option<Move>; 2]>,
    /// Cutoff score per (side, from square, to square) for quiet moves.
    history: Vec<[[i32; 64]; 64]>,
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

    /// Whether this position occurred before with the same side to move. Only the last
    /// `halfmove_clock` plies can hold it: a capture or pawn move cannot be undone.
    fn is_repetition(&self, board: &Board) -> bool {
        let reversible = board.halfmove_clock() as usize;
        self.path
            .iter()
            .rev()
            .take(reversible)
            .skip(1) // the parent has the other side to move
            .step_by(2)
            .any(|&hash| hash == board.hash())
    }

    fn negamax(&mut self, board: &Board, depth: u32, ply: i32, mut alpha: i32, beta: i32) -> i32 {
        if self.out_of_time() {
            return 0;
        }
        if self.is_repetition(board) || board.halfmove_clock() >= 100 {
            return 0; // draw by repetition or by the fifty-move rule
        }
        if depth == 0 {
            return self.quiesce(board, ply, alpha, beta);
        }
        self.nodes += 1;

        let key = board.hash();
        let mut table_move = None;
        if let Some(entry) = self.table.probe(key) {
            table_move = entry.best;
            if entry.depth >= depth {
                let score = score_from_table(entry.score, ply);
                match entry.bound {
                    Bound::Exact => return score,
                    Bound::Lower if score >= beta => return beta,
                    Bound::Upper if score <= alpha => return alpha,
                    _ => {}
                }
            }
        }

        let mut moves = legal_moves(board);
        let in_check = board.in_check();
        if moves.is_empty() {
            // Checkmate (prefer the quickest mate) or stalemate.
            return if in_check { -MATE + ply } else { 0 };
        }

        // Null move: let the opponent move twice. If we still stay above beta, a real move
        // would too (except in zugzwang), so the search can stop here.
        if !in_check && depth >= 3 && ply > 0 && beta < MATE - 1000 && has_pieces(board) {
            let reduction = if depth > 6 { 3 } else { 2 };
            self.path.push(key);
            let score = -self.negamax(
                &board.make_null_move(),
                depth - 1 - reduction,
                ply + 1,
                -beta,
                -beta + 1,
            );
            self.path.pop();
            if self.aborted {
                return 0;
            }
            if score >= beta {
                return beta;
            }
        }

        let killers = self.killers_at(ply);
        let history = &self.history[board.side_to_move().index()];
        order_moves_with(board, &mut moves, table_move, killers, Some(history));
        let mut best_move = None;
        self.path.push(key);
        for (i, mv) in moves.into_iter().enumerate() {
            let child = board.make_move(mv);
            let quiet = !is_noisy(board, mv);
            let score = if i == 0 {
                -self.negamax(&child, depth - 1, ply + 1, -beta, -alpha)
            } else {
                // Late quiet moves: one ply less first. Then a null window around alpha;
                // only a move that beats alpha is searched again, fully.
                let late = depth >= 3 && i >= 3 && quiet && !in_check && !child.in_check();
                let reduction = u32::from(late && !killers.contains(&Some(mv)));
                let mut score =
                    -self.negamax(&child, depth - 1 - reduction, ply + 1, -alpha - 1, -alpha);
                if score > alpha && reduction > 0 {
                    score = -self.negamax(&child, depth - 1, ply + 1, -alpha - 1, -alpha);
                }
                if score > alpha && score < beta {
                    score = -self.negamax(&child, depth - 1, ply + 1, -beta, -alpha);
                }
                score
            };
            if self.aborted {
                self.path.pop();
                return 0;
            }
            if score >= beta {
                // The opponent will avoid this line: cut off, remember the refutation.
                self.path.pop();
                if quiet {
                    self.remember_cutoff(board, mv, depth, ply);
                }
                self.store(key, depth, beta, Bound::Lower, Some(mv), ply);
                return beta;
            }
            if score > alpha {
                alpha = score;
                best_move = Some(mv);
            }
        }
        self.path.pop();
        let bound = if best_move.is_some() {
            Bound::Exact
        } else {
            Bound::Upper
        };
        self.store(key, depth, alpha, bound, best_move.or(table_move), ply);
        alpha
    }

    fn killers_at(&self, ply: i32) -> [Option<Move>; 2] {
        self.killers.get(ply as usize).copied().unwrap_or([None; 2])
    }

    /// A quiet move refuted the opponent's move: try it early in sibling positions (killer)
    /// and, weighted by depth, everywhere (history).
    fn remember_cutoff(&mut self, board: &Board, mv: Move, depth: u32, ply: i32) {
        if let Some(slot) = self.killers.get_mut(ply as usize)
            && slot[0] != Some(mv)
        {
            *slot = [Some(mv), slot[0]];
        }
        let entry = &mut self.history[board.side_to_move().index()][mv.from.index()][mv.to.index()];
        *entry = (*entry + (depth * depth) as i32).min(HISTORY_MAX);
    }

    fn store(
        &mut self,
        key: u64,
        depth: u32,
        score: i32,
        bound: Bound,
        best: Option<Move>,
        ply: i32,
    ) {
        self.table.store(Entry {
            key,
            depth,
            score: score_to_table(score, ply),
            bound,
            best,
        });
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

/// Whether the side to move has a piece besides king and pawns (null move is unsafe in
/// pawn endings, where zugzwang is common).
fn has_pieces(board: &Board) -> bool {
    let us = board.side_to_move();
    [
        PieceKind::Knight,
        PieceKind::Bishop,
        PieceKind::Rook,
        PieceKind::Queen,
    ]
    .iter()
    .any(|&kind| board.pieces_of(us, kind).count() > 0)
}

fn order_moves(board: &Board, moves: &mut [Move], first: Option<Move>) {
    order_moves_with(board, moves, first, [None; 2], None);
}

/// Sort key, higher first: the move from the table (or the previous depth), then captures
/// by MVV-LVA and promotions, then the killers, then quiet moves by history score.
fn order_moves_with(
    board: &Board,
    moves: &mut [Move],
    first: Option<Move>,
    killers: [Option<Move>; 2],
    history: Option<&[[i32; 64]; 64]>,
) {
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
        } else if mv.promotion.is_none() {
            key = if Some(*mv) == killers[0] {
                9_000
            } else if Some(*mv) == killers[1] {
                8_000
            } else {
                history.map_or(0, |h| h[mv.from.index()][mv.to.index()])
            };
        }
        key
    };
    moves.sort_by_key(|mv| std::cmp::Reverse(key(mv)));
}

/// Finds a move within the limits. `history` holds the hashes of the game's earlier
/// positions (oldest first, without the current one) for repetition detection; `table`
/// is kept between searches. Calls `report` after each finished depth. Returns None only
/// without legal moves; if stopped before depth 1 finishes, the first move.
pub fn search(
    board: &Board,
    history: &[u64],
    limits: &Limits,
    table: &mut Table,
    stop: &AtomicBool,
    report: &mut dyn FnMut(&Report),
) -> Option<Move> {
    let start = Instant::now();
    let mut root_moves = legal_moves(board);
    let mut best = *root_moves.first()?;
    if root_moves.len() == 1 {
        return Some(best); // forced: no need to think
    }
    let side = board.side_to_move();
    let soft_limit = limits.soft_limit(side);
    let mut path = history.to_vec();
    path.push(board.hash());
    let mut searcher = Searcher {
        stop,
        table,
        deadline: limits.time_budget(side).map(|t| start + t),
        node_limit: limits.nodes,
        nodes: 0,
        aborted: false,
        path,
        killers: vec![[None; 2]; MAX_PLY],
        history: vec![[[0; 64]; 64]; 2],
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
        if soft_limit.is_some_and(|soft| start.elapsed() >= soft) {
            break; // the next depth would most likely not finish in time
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
        let mut table = Table::default();
        let stop = AtomicBool::new(false);
        let mv = search(&board, &[], &limits, &mut table, &stop, &mut |r| {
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
        let mut table = Table::default();
        let mv = search(
            &board,
            &[],
            &Limits::default(),
            &mut table,
            &stopped,
            &mut |_| {},
        )
        .unwrap();
        assert!(legal_moves(&board).contains(&mv));
        let limits = Limits {
            nodes: Some(500),
            ..Limits::default()
        };
        let go = AtomicBool::new(false);
        let mv = search(&board, &[], &limits, &mut table, &go, &mut |_| {}).unwrap();
        assert!(legal_moves(&board).contains(&mv));
    }

    #[test]
    fn a_losing_side_takes_the_repetition() {
        // Black is a queen up. White's Kg2 repeats a position from the game (given as
        // history), which is a draw: far better for White than anything else. (Kg1 is
        // illegal, the queen covers it; Kh2 is the only other move.)
        let board = Board::from_fen("k7/8/8/8/3q4/8/8/7K w - - 10 40").unwrap();
        let after_kg2 = board.make_move(crate::movegen::parse_uci(&board, "h1g2").unwrap());
        let limits = Limits {
            depth: Some(3),
            ..Limits::default()
        };
        let (mut table, stop) = (Table::default(), AtomicBool::new(false));
        let mv = search(
            &board,
            &[after_kg2.hash()],
            &limits,
            &mut table,
            &stop,
            &mut |_| {},
        );
        assert_eq!(mv.unwrap().to_string(), "h1g2");
        // Without that history White is simply lost.
        let mut scores = Vec::new();
        let mut table = Table::default();
        search(&board, &[], &limits, &mut table, &stop, &mut |r| {
            scores.push(r.score)
        });
        assert!(*scores.last().unwrap() < -500);
    }

    #[test]
    fn the_table_saves_work_on_a_second_search() {
        let board =
            Board::from_fen("r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3")
                .unwrap();
        let limits = Limits {
            depth: Some(4),
            ..Limits::default()
        };
        let (mut table, stop) = (Table::default(), AtomicBool::new(false));
        let mut nodes = Vec::new();
        for _ in 0..2 {
            let mut last = 0;
            search(&board, &[], &limits, &mut table, &stop, &mut |r| {
                last = r.nodes
            });
            nodes.push(last);
        }
        assert!(nodes[1] < nodes[0] / 2, "{nodes:?}");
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
        // No new depth after half the budget, but only with a clock.
        assert_eq!(
            limits.soft_limit(Color::White),
            Some(Duration::from_millis(1_235))
        );
        assert_eq!(fixed.soft_limit(Color::White), None);
        assert_eq!(Limits::parse(&["depth", "6"]).depth, Some(6));
    }
}
