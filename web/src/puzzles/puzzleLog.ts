// Local record of finished puzzles, for the puzzle statistics and achievements.
// The backend only keeps the current rating; until it offers a history
// (see the issue linked in web/CLAUDE.md) this browser keeps its own log.

export interface PuzzleRecord {
  id: string
  /** ISO time the puzzle was finished. */
  at: string
  source: 'lichess' | 'own-game'
  /** Puzzle difficulty as the backend sends it. */
  rating: number
  themes: string[]
  solved: boolean
  /** Solved without a hint and without a wrong move. */
  clean: boolean
  misses: number
  hints: number
  seconds: number
  /** Own puzzle rating after this puzzle, if the backend sent an update. */
  ratingAfter: number | null
}

const KEY = 'chess-coach.puzzles.v1'
const MAX = 5000

function valid(r: unknown): r is PuzzleRecord {
  if (!r || typeof r !== 'object') return false
  const x = r as Record<string, unknown>
  return (
    typeof x.id === 'string' &&
    typeof x.at === 'string' &&
    (x.source === 'lichess' || x.source === 'own-game') &&
    typeof x.rating === 'number' &&
    Array.isArray(x.themes) &&
    typeof x.solved === 'boolean' &&
    typeof x.clean === 'boolean' &&
    typeof x.misses === 'number' &&
    typeof x.hints === 'number' &&
    typeof x.seconds === 'number' &&
    (x.ratingAfter === null || typeof x.ratingAfter === 'number')
  )
}

/** Parses stored JSON; anything broken is dropped, never thrown. */
export function parseLog(raw: string | null): PuzzleRecord[] {
  if (!raw) return []
  try {
    const data: unknown = JSON.parse(raw)
    return Array.isArray(data) ? data.filter(valid) : []
  } catch {
    return []
  }
}

export function loadLog(): PuzzleRecord[] {
  try {
    return parseLog(localStorage.getItem(KEY))
  } catch {
    return []
  }
}

/** Adds a record (oldest ones go once the log is full). */
export function appendRecord(record: PuzzleRecord): void {
  try {
    const log = [...loadLog(), record].slice(-MAX)
    localStorage.setItem(KEY, JSON.stringify(log))
  } catch {
    // storage full or blocked: statistics just miss this puzzle
  }
}
