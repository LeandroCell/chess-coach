//! Transposition table: a fixed-size memory of positions already searched, indexed by the
//! Zobrist hash. The same position is reached by many move orders (transpositions) and
//! again at every new depth of iterative deepening; the table then gives
//! - a score to reuse, if it was searched at least as deep, and
//! - the best move found last time, to try first (better ordering, earlier cutoffs).
//!
//! One entry per slot, always replaced by the newest search ("always replace"): simple,
//! and good enough until measurements say otherwise.

use crate::moves::Move;
use crate::search::MATE;

/// What the stored score means. Alpha-beta often only proves a bound, not the exact value.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Bound {
    /// The exact score.
    Exact,
    /// At least this score (the search cut off: a move was good enough for a cutoff).
    Lower,
    /// At most this score (no move reached alpha).
    Upper,
}

#[derive(Clone, Copy, Debug)]
pub struct Entry {
    pub key: u64,
    pub depth: u32,
    pub score: i32,
    pub bound: Bound,
    pub best: Option<Move>,
}

pub struct Table {
    entries: Vec<Option<Entry>>,
}

/// Default size: 2^18 slots, a few megabytes.
pub const DEFAULT_SLOTS: usize = 1 << 18;

impl Default for Table {
    fn default() -> Self {
        Table::new(DEFAULT_SLOTS)
    }
}

impl Table {
    /// A table with `slots` entries, rounded up to a power of two.
    pub fn new(slots: usize) -> Table {
        Table {
            entries: vec![None; slots.max(1).next_power_of_two()],
        }
    }

    fn slot(&self, key: u64) -> usize {
        (key as usize) & (self.entries.len() - 1)
    }

    /// The entry for this exact position, if stored (the full key guards against two
    /// positions sharing a slot).
    pub fn probe(&self, key: u64) -> Option<Entry> {
        self.entries[self.slot(key)].filter(|entry| entry.key == key)
    }

    pub fn store(&mut self, entry: Entry) {
        let slot = self.slot(entry.key);
        self.entries[slot] = Some(entry);
    }

    pub fn clear(&mut self) {
        self.entries.fill(None);
    }
}

/// Mate scores count plies from the root. Stored, they must count from the stored position
/// instead, or a mate found at one depth would look nearer or farther when reused elsewhere.
pub fn score_to_table(score: i32, ply: i32) -> i32 {
    if score > MATE - 1000 {
        score + ply
    } else if score < -(MATE - 1000) {
        score - ply
    } else {
        score
    }
}

pub fn score_from_table(score: i32, ply: i32) -> i32 {
    if score > MATE - 1000 {
        score - ply
    } else if score < -(MATE - 1000) {
        score + ply
    } else {
        score
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stores_and_finds_by_full_key() {
        let mut table = Table::new(1000); // rounded up to 1024 slots
        let entry = Entry {
            key: 5,
            depth: 3,
            score: 42,
            bound: Bound::Exact,
            best: None,
        };
        table.store(entry);
        assert_eq!(table.probe(5).map(|e| e.score), Some(42));
        assert!(table.probe(5 + 1024).is_none()); // same slot, other position
        table.clear();
        assert!(table.probe(5).is_none());
    }

    #[test]
    fn mate_scores_are_stored_relative_to_the_position() {
        let mate_in_3_plies_from_root = MATE - 3;
        let stored = score_to_table(mate_in_3_plies_from_root, 2); // mate in 1 from here
        assert_eq!(stored, MATE - 1);
        assert_eq!(score_from_table(stored, 4), MATE - 5);
        assert_eq!(score_to_table(120, 7), 120);
    }
}
