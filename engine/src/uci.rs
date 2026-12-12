//! The UCI protocol: the GUI (or the chess coach backend) sends text commands on stdin,
//! the engine answers on stdout. Spec: "Description of the universal chess interface (UCI)"
//! by Stefan Meyer-Kahlen (April 2006).
//!
//! `go` starts the search in its own thread, so the loop keeps reading commands: `stop`
//! sets a flag the search checks, `isready` is answered right away. The search thread
//! writes `info` lines and finally `bestmove`. Output goes to any `Write` behind a mutex,
//! so tests can drive `Uci` with a buffer instead of a process.

use std::io::{self, BufRead, Write};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};

use crate::board::Board;
use crate::movegen::parse_uci;
use crate::search::{Limits, search};
use crate::tt::Table;
use crate::{AUTHOR, full_name};

/// What the loop should do after a command.
#[derive(Debug, PartialEq, Eq)]
pub enum Flow {
    Continue,
    Quit,
}

pub struct Uci<W: Write + Send + 'static> {
    board: Board,
    /// Hashes of the positions before `board` in this game, for repetition detection.
    history: Vec<u64>,
    /// Kept between moves of a game; cleared by `ucinewgame`.
    table: Arc<Mutex<Table>>,
    out: Arc<Mutex<W>>,
    stop: Arc<AtomicBool>,
    worker: Option<JoinHandle<()>>,
    /// The running search has no limit and only ends with `stop`.
    infinite: bool,
}

/// Locks a mutex; a panic in another thread does not make the data unusable here.
fn lock<T>(mutex: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    mutex
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

/// Writes one line and flushes; write errors are ignored (nobody left to tell).
fn say<W: Write>(out: &Mutex<W>, line: &str) {
    let mut out = lock(out);
    let _ = writeln!(out, "{line}");
    let _ = out.flush();
}

impl<W: Write + Send + 'static> Uci<W> {
    pub fn new(out: W) -> Uci<W> {
        Uci {
            board: Board::startpos(),
            history: Vec::new(),
            table: Arc::new(Mutex::new(Table::default())),
            out: Arc::new(Mutex::new(out)),
            stop: Arc::new(AtomicBool::new(false)),
            worker: None,
            infinite: false,
        }
    }

    /// The current position (after the last `position` command).
    pub fn board(&self) -> &Board {
        &self.board
    }

    /// Waits for a running search to end, stopping it first if `stop` is set.
    fn finish_search(&mut self, stop: bool) {
        if stop {
            self.stop.store(true, Ordering::Relaxed);
        }
        if let Some(worker) = self.worker.take() {
            let _ = worker.join();
        }
    }

    /// Waits until a running search has written its `bestmove` (it must have a limit).
    pub fn wait(&mut self) {
        self.finish_search(false);
    }

    /// Handles one command line. Unknown commands and malformed `position` commands
    /// are ignored, as the spec asks; an `info string` line says why.
    pub fn handle(&mut self, line: &str) -> Flow {
        let mut words = line.split_whitespace();
        match words.next() {
            Some("uci") => {
                say(&self.out, &format!("id name {}", full_name()));
                say(&self.out, &format!("id author {AUTHOR}"));
                say(&self.out, "uciok");
            }
            Some("isready") => say(&self.out, "readyok"),
            Some("ucinewgame") => {
                self.finish_search(true);
                self.board = Board::startpos();
                self.history.clear();
                lock(&self.table).clear();
            }
            Some("position") => {
                self.finish_search(true);
                let rest: Vec<&str> = words.collect();
                match parse_position(&rest) {
                    Ok((board, history)) => {
                        self.board = board;
                        self.history = history;
                    }
                    Err(why) => say(&self.out, &format!("info string ignored position: {why}")),
                }
            }
            Some("go") => {
                self.finish_search(true);
                let words: Vec<&str> = words.collect();
                let limits = Limits::parse(&words);
                self.infinite = limits.infinite;
                self.start_search(limits);
            }
            Some("stop") => self.finish_search(true),
            // Debug helper (not UCI, but common): print the board.
            Some("d") => say(&self.out, &self.board.to_string()),
            Some("quit") => {
                self.finish_search(true);
                return Flow::Quit;
            }
            // "ponderhit", "setoption", "debug", "register" and unknown words.
            _ => {}
        }
        Flow::Continue
    }

    fn start_search(&mut self, limits: Limits) {
        self.stop = Arc::new(AtomicBool::new(false));
        let (board, out, stop) = (self.board, Arc::clone(&self.out), Arc::clone(&self.stop));
        let (history, table) = (self.history.clone(), Arc::clone(&self.table));
        self.worker = Some(thread::spawn(move || {
            let mut table = lock(&table);
            let best = search(
                &board,
                &history,
                &limits,
                &mut table,
                &stop,
                &mut |report| {
                    say(&out, &report.to_string());
                },
            );
            // UCI writes "0000" for "no move" (checkmate or stalemate).
            let best = best.map_or_else(|| "0000".to_string(), |mv| mv.to_string());
            say(&out, &format!("bestmove {best}"));
        }));
    }

    /// End of input: let a limited search finish, stop an infinite one.
    pub fn end_of_input(&mut self) {
        let infinite = self.infinite;
        self.finish_search(infinite);
    }
}

/// `position startpos [moves ...]` or `position fen <6 fields> [moves ...]`: the final
/// position and the hashes of the positions before it.
fn parse_position(words: &[&str]) -> Result<(Board, Vec<u64>), String> {
    let moves_at = words.iter().position(|&w| w == "moves");
    let (setup, moves) = match moves_at {
        Some(i) => (&words[..i], &words[i + 1..]),
        None => (words, &[][..]),
    };
    let mut board = match setup.split_first() {
        Some((&"startpos", [])) => Board::startpos(),
        Some((&"fen", fen)) => Board::from_fen(&fen.join(" ")).map_err(|e| e.to_string())?,
        _ => return Err("expected 'startpos' or 'fen ...'".to_string()),
    };
    let mut history = Vec::with_capacity(moves.len());
    for text in moves {
        let mv = parse_uci(&board, text).ok_or_else(|| format!("illegal move {text}"))?;
        history.push(board.hash());
        board = board.make_move(mv);
    }
    Ok((board, history))
}

/// Reads commands from stdin until `quit` or end of input.
pub fn run() -> io::Result<()> {
    let mut uci = Uci::new(io::stdout());
    for line in io::stdin().lock().lines() {
        if uci.handle(&line?) == Flow::Quit {
            return Ok(());
        }
    }
    uci.end_of_input();
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{Duration, Instant};

    /// A `Write` the test can read back while `Uci` owns a clone.
    #[derive(Clone, Default)]
    struct Buffer(Arc<Mutex<Vec<u8>>>);

    impl Write for Buffer {
        fn write(&mut self, data: &[u8]) -> io::Result<usize> {
            self.0.lock().unwrap().extend_from_slice(data);
            Ok(data.len())
        }
        fn flush(&mut self) -> io::Result<()> {
            Ok(())
        }
    }

    impl Buffer {
        fn text(&self) -> String {
            String::from_utf8(self.0.lock().unwrap().clone()).unwrap()
        }
    }

    /// Runs the commands, waits for a running search, returns everything written.
    fn talk(commands: &[&str]) -> (Uci<Buffer>, String) {
        let buffer = Buffer::default();
        let mut uci = Uci::new(buffer.clone());
        for command in commands {
            uci.handle(command);
        }
        uci.wait();
        (uci, buffer.text())
    }

    fn bestmove(text: &str) -> &str {
        let line = text.lines().last().unwrap();
        line.strip_prefix("bestmove ").unwrap()
    }

    #[test]
    fn handshake() {
        let (_, text) = talk(&["uci", "isready"]);
        assert!(text.starts_with("id name Chess Coach Engine "));
        assert!(text.contains("id author Leandro\nuciok\nreadyok\n"));
    }

    #[test]
    fn position_with_moves() {
        let (uci, _) = talk(&["position startpos moves e2e4 e7e5 g1f3"]);
        assert_eq!(
            uci.board().to_fen(),
            "rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2"
        );
        let (uci, _) = talk(&["position fen 4k3/8/8/8/8/8/4P3/4K3 w - - 0 1 moves e2e4"]);
        assert_eq!(uci.board().to_fen(), "4k3/8/8/8/4P3/8/8/4K3 b - e3 0 1");
        let (uci, _) = talk(&["position startpos moves e2e4", "ucinewgame"]);
        assert_eq!(uci.board(), &Board::startpos());
    }

    #[test]
    fn bad_positions_are_ignored_with_a_note() {
        let (uci, text) = talk(&["position startpos moves e2e5", "position fen 8/8 w"]);
        assert_eq!(text.matches("info string ignored position").count(), 2);
        assert_eq!(uci.board(), &Board::startpos());
    }

    #[test]
    fn go_depth_reports_and_plays_a_legal_move() {
        let (uci, text) = talk(&["position startpos moves e2e4", "go depth 2"]);
        assert!(text.contains("info depth 1 score cp "), "{text}");
        assert!(text.contains("info depth 2 "), "{text}");
        assert!(parse_uci(uci.board(), bestmove(&text)).is_some(), "{text}");
    }

    #[test]
    fn go_finds_the_mate() {
        let (_, text) = talk(&[
            "position fen 6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1",
            "go depth 3",
        ]);
        assert_eq!(bestmove(&text), "a1a8");
        assert!(text.contains("score mate 1"));
    }

    #[test]
    fn without_legal_moves_the_answer_is_0000() {
        let (_, text) = talk(&["position fen R5k1/5ppp/8/8/8/8/8/6K1 b - - 1 1", "go"]);
        assert_eq!(text, "bestmove 0000\n");
    }

    #[test]
    fn stop_ends_an_infinite_search_quickly() {
        let buffer = Buffer::default();
        let mut uci = Uci::new(buffer.clone());
        uci.handle("go infinite");
        uci.handle("isready"); // answered while the search runs
        thread::sleep(Duration::from_millis(50));
        let started = Instant::now();
        uci.handle("stop");
        assert!(started.elapsed() < Duration::from_secs(2));
        let text = buffer.text();
        assert!(text.contains("readyok"));
        assert!(
            parse_uci(&Board::startpos(), bestmove(&text)).is_some(),
            "{text}"
        );
    }

    #[test]
    fn movetime_is_respected() {
        let started = Instant::now();
        let (_, text) = talk(&["go movetime 200"]);
        let elapsed = started.elapsed();
        assert!(elapsed < Duration::from_millis(1500), "{elapsed:?}");
        assert!(
            parse_uci(&Board::startpos(), bestmove(&text)).is_some(),
            "{text}"
        );
    }

    #[test]
    fn position_moves_feed_the_repetition_history() {
        let (uci, _) = talk(&["position startpos moves g1f3 g8f6 f3g1 f6g8"]);
        assert_eq!(uci.history.len(), 4);
        assert_eq!(uci.history[0], uci.board().hash()); // back at the start position
    }

    #[test]
    fn quit_ends_and_unknown_commands_are_ignored() {
        let buffer = Buffer::default();
        let mut uci = Uci::new(buffer.clone());
        assert_eq!(uci.handle("stop"), Flow::Continue);
        assert_eq!(uci.handle("banana"), Flow::Continue);
        assert_eq!(uci.handle("quit"), Flow::Quit);
        assert!(buffer.text().is_empty());
    }
}
