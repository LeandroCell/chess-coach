import { api, apiMode } from '../api/client.ts'
import { appendRecord } from '../puzzles/puzzleLog.ts'
import type { LeaguePuzzle } from './puzzles.ts'

export interface Effort {
  hintsUsed: number
  misses: number
  seconds: number
}

/** One request after the other, so a first wrong try is rated before the solution arrives. */
let queue: Promise<unknown> = Promise.resolve()

/**
 * Sends a finished try to the backend, which rates it like any other puzzle (only the first
 * try counts). The league itself works without it: if the backend is off or does not know
 * the puzzle, only the rating and the history miss this try.
 */
export function reportTry(puzzleId: string, moves: string[], effort: Effort): void {
  if (apiMode !== 'api') return
  queue = queue
    .then(() =>
      api.POST('/api/puzzles/{puzzleId}/attempt', {
        params: { path: { puzzleId } },
        body: { moves, ...effort },
      }),
    )
    .catch(() => undefined)
}

/** Adds a solved puzzle to this browser's own log (fallback for the statistics). */
export function logSolved(puzzle: LeaguePuzzle, theme: string | null, effort: Effort): void {
  appendRecord({
    id: puzzle.id,
    at: new Date().toISOString(),
    source: 'lichess',
    rating: puzzle.rating,
    themes: theme ? [theme] : [],
    solved: true,
    clean: effort.misses === 0 && effort.hintsUsed === 0,
    misses: effort.misses,
    hints: effort.hintsUsed,
    seconds: effort.seconds,
    ratingAfter: null,
  })
}
