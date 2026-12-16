import { describe, expect, it } from 'vitest'
import history from '../../../contracts/fixtures/puzzle-history.json'
import type { PuzzleHistoryEntry } from '../api/schema.gen.ts'
import { fromEntry, fromHistory } from './puzzleHistory.ts'

const base: PuzzleHistoryEntry = {
  id: 1,
  puzzleId: 'p1',
  finishedAt: '2026-12-11T14:20:12Z',
  source: 'lichess',
  puzzleRating: 1500,
  themes: ['fork'],
  solved: true,
  gaveUp: false,
  firstTry: true,
  hintsUsed: 0,
  misses: 0,
  seconds: 30,
  ratingAfter: 1510,
}

describe('puzzle history', () => {
  it('turns entries into records, oldest first', () => {
    const records = fromHistory(history.entries as PuzzleHistoryEntry[])
    expect(records.map((r) => r.at)).toEqual(
      [...history.entries].reverse().map((e) => e.finishedAt),
    )
  })

  it('counts a solve without hints and misses as clean', () => {
    expect(fromEntry(base).clean).toBe(true)
    expect(fromEntry({ ...base, hintsUsed: 1 }).clean).toBe(false)
    expect(fromEntry({ ...base, solved: false, gaveUp: true }).clean).toBe(false)
  })

  it('uses the first try for old entries without counts', () => {
    const old = { ...base, hintsUsed: null, misses: null, seconds: null }
    expect(fromEntry(old).clean).toBe(true)
    expect(fromEntry({ ...old, firstTry: false }).clean).toBe(false)
    expect(fromEntry(old).seconds).toBeNull()
  })
})
