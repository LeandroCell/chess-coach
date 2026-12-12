//! Entry point: the UCI loop over stdin/stdout (see `uci.rs`).

fn main() -> std::io::Result<()> {
    chess_coach_engine::uci::run()
}
