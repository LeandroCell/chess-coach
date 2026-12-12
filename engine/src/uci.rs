//! The UCI protocol: the GUI (or the chess coach backend) sends text commands on stdin,
//! the engine answers on stdout. Spec: "Description of the universal chess interface (UCI)"
//! by Stefan Meyer-Kahlen (April 2006).
//!
//! `Uci::handle` processes one line and writes the answer to any `Write`, so tests can
//! drive it without a process. There is no search yet: `go` answers at once with the
//! first legal move (placeholder until alpha-beta, next roadmap step). Because `go`
//! finishes before the next command is read, `stop` has nothing to stop yet.

use std::io::{self, BufRead, Write};

use crate::board::Board;
use crate::movegen::{legal_moves, parse_uci};
use crate::{AUTHOR, full_name};

/// What the loop should do after a command.
#[derive(Debug, PartialEq, Eq)]
pub enum Flow {
    Continue,
    Quit,
}

pub struct Uci {
    board: Board,
}

impl Default for Uci {
    fn default() -> Self {
        Uci {
            board: Board::startpos(),
        }
    }
}

impl Uci {
    /// The current position (after the last `position` command).
    pub fn board(&self) -> &Board {
        &self.board
    }

    /// Handles one command line. Unknown commands and malformed `position` commands
    /// are ignored, as the spec asks; a `info string` line says why.
    pub fn handle(&mut self, line: &str, out: &mut impl Write) -> io::Result<Flow> {
        let mut words = line.split_whitespace();
        match words.next() {
            Some("uci") => {
                writeln!(out, "id name {}", full_name())?;
                writeln!(out, "id author {AUTHOR}")?;
                writeln!(out, "uciok")?;
            }
            Some("isready") => writeln!(out, "readyok")?,
            Some("ucinewgame") => self.board = Board::startpos(),
            Some("position") => {
                let rest: Vec<&str> = words.collect();
                match parse_position(&rest) {
                    Ok(board) => self.board = board,
                    Err(why) => writeln!(out, "info string ignored position: {why}")?,
                }
            }
            Some("go") => {
                // UCI writes "0000" for "no move" (checkmate or stalemate).
                let best = legal_moves(&self.board)
                    .first()
                    .map_or_else(|| "0000".to_string(), |mv| mv.to_string());
                writeln!(out, "bestmove {best}")?;
            }
            // Debug helper (not UCI, but common): print the board.
            Some("d") => writeln!(out, "{}", self.board)?,
            Some("quit") => return Ok(Flow::Quit),
            // "stop", "ponderhit", "setoption", "debug", "register" and unknown words.
            _ => {}
        }
        out.flush()?;
        Ok(Flow::Continue)
    }
}

/// `position startpos [moves ...]` or `position fen <6 fields> [moves ...]`.
fn parse_position(words: &[&str]) -> Result<Board, String> {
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
    for text in moves {
        let mv = parse_uci(&board, text).ok_or_else(|| format!("illegal move {text}"))?;
        board = board.make_move(mv);
    }
    Ok(board)
}

/// Reads commands from stdin until `quit` or end of input.
pub fn run() -> io::Result<()> {
    let mut uci = Uci::default();
    let stdout = io::stdout();
    let mut out = stdout.lock();
    for line in io::stdin().lock().lines() {
        if uci.handle(&line?, &mut out)? == Flow::Quit {
            break;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Runs the commands and returns everything the engine wrote.
    fn talk(uci: &mut Uci, commands: &[&str]) -> String {
        let mut out = Vec::new();
        for command in commands {
            uci.handle(command, &mut out).unwrap();
        }
        String::from_utf8(out).unwrap()
    }

    #[test]
    fn handshake() {
        let text = talk(&mut Uci::default(), &["uci", "isready"]);
        assert!(text.starts_with("id name Chess Coach Engine "));
        assert!(text.contains("id author Leandro\nuciok\nreadyok\n"));
    }

    #[test]
    fn position_with_moves() {
        let mut uci = Uci::default();
        talk(&mut uci, &["position startpos moves e2e4 e7e5 g1f3"]);
        assert_eq!(
            uci.board().to_fen(),
            "rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2"
        );
        talk(
            &mut uci,
            &["position fen 4k3/8/8/8/8/8/4P3/4K3 w - - 0 1 moves e2e4"],
        );
        assert_eq!(uci.board().to_fen(), "4k3/8/8/8/4P3/8/8/4K3 b - e3 0 1");
        talk(&mut uci, &["ucinewgame"]);
        assert_eq!(uci.board(), &Board::startpos());
    }

    #[test]
    fn bad_positions_are_ignored_with_a_note() {
        let mut uci = Uci::default();
        let text = talk(
            &mut uci,
            &["position startpos moves e2e5", "position fen 8/8 w"],
        );
        assert_eq!(text.matches("info string ignored position").count(), 2);
        assert_eq!(uci.board(), &Board::startpos());
    }

    #[test]
    fn go_always_answers_with_a_legal_move() {
        let mut uci = Uci::default();
        let text = talk(&mut uci, &["position startpos moves e2e4", "go depth 1"]);
        let best = text.trim().strip_prefix("bestmove ").unwrap();
        assert!(parse_uci(uci.board(), best).is_some());
        let mated = talk(
            &mut uci,
            &["position fen R5k1/5ppp/8/8/8/8/8/6K1 b - - 1 1", "go"],
        );
        assert_eq!(mated, "bestmove 0000\n");
    }

    #[test]
    fn quit_ends_and_unknown_commands_are_ignored() {
        let mut uci = Uci::default();
        let mut out = Vec::new();
        assert_eq!(uci.handle("stop", &mut out).unwrap(), Flow::Continue);
        assert_eq!(uci.handle("banana", &mut out).unwrap(), Flow::Continue);
        assert_eq!(uci.handle("quit", &mut out).unwrap(), Flow::Quit);
        assert!(out.is_empty());
    }
}
