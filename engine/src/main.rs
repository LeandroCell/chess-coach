//! Entry point. The UCI loop (`uci`, `isready`, `position`, `go`, ...) comes in a later step;
//! for now the program only says who it is.

fn main() {
    println!(
        "{} by {}",
        chess_coach_engine::full_name(),
        chess_coach_engine::AUTHOR
    );
}
