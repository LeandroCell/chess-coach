//! Starts the real engine binary and talks UCI over stdin/stdout, as the backend will.

use std::io::Write;
use std::process::{Command, Stdio};

#[test]
fn engine_answers_over_stdin_and_stdout() {
    let mut child = Command::new(env!("CARGO_BIN_EXE_chess-coach-engine"))
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .expect("engine starts");
    child
        .stdin
        .take()
        .expect("stdin is piped")
        .write_all(b"uci\nisready\nposition startpos moves e2e4\ngo movetime 100\nquit\n")
        .expect("commands are sent");
    let output = child.wait_with_output().expect("engine exits after quit");
    assert!(output.status.success());
    let text = String::from_utf8(output.stdout).unwrap();
    let lines: Vec<&str> = text.lines().collect();
    assert!(
        lines.contains(&"uciok") && lines.contains(&"readyok"),
        "{text}"
    );
    let best = lines.last().unwrap();
    assert!(best.starts_with("bestmove ") && best.len() >= 13, "{text}");
}
