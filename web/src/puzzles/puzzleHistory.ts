// Puzzle statistics from the backend's history (GET /api/puzzles/history).
// The browser's own log (puzzleLog.ts) stays as a fallback when the backend
// cannot be reached.
import { useEffect, useState } from 'react'
import { api } from '../api/client.ts'
import type { PuzzleHistoryEntry } from '../api/schema.gen.ts'
import { loadLog, type PuzzleRecord } from './puzzleLog.ts'

/** One backend entry as a statistics record. */
export function fromEntry(e: PuzzleHistoryEntry): PuzzleRecord {
  const misses = e.misses ?? 0
  const hints = e.hintsUsed ?? 0
  return {
    id: e.puzzleId,
    at: e.finishedAt,
    source: e.source,
    rating: e.puzzleRating,
    themes: e.themes,
    solved: e.solved,
    // Old entries have no hint/miss counts; the rated first try is the best guess.
    clean:
      e.solved && (e.misses === null || e.hintsUsed === null ? e.firstTry : misses + hints === 0),
    misses,
    hints,
    seconds: e.seconds,
    ratingAfter: e.ratingAfter,
  }
}

/** Backend entries (newest first, as sent) as records, oldest first. */
export const fromHistory = (entries: readonly PuzzleHistoryEntry[]) =>
  entries.map(fromEntry).reverse()

const PAGE = 5000

async function fetchAll(): Promise<PuzzleRecord[] | null> {
  const entries: PuzzleHistoryEntry[] = []
  let before: number | undefined
  for (;;) {
    const { data } = await api.GET('/api/puzzles/history', {
      params: { query: { limit: PAGE, before } },
    })
    if (!data) return null
    entries.push(...data.entries)
    if (data.nextBefore === null) return fromHistory(entries)
    before = data.nextBefore
  }
}

/** All finished puzzles, oldest first: from the backend, else this browser's log. */
export function usePuzzleLog(): PuzzleRecord[] {
  const [log, setLog] = useState<PuzzleRecord[]>(loadLog)
  useEffect(() => {
    let live = true
    fetchAll()
      .then((records) => live && records && setLog(records))
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [])
  return log
}
