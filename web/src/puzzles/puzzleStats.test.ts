import { describe, expect, it } from 'vitest'
import { chesscomEstimate } from './puzzle.ts'
import { parseLog, type PuzzleRecord } from './puzzleLog.ts'
import {
  difficultyRows,
  puzzleAchievements,
  puzzleOverview,
  ratingSeries,
  themeRows,
} from './puzzleStats.ts'

let n = 0
const rec = (over: Partial<PuzzleRecord> = {}): PuzzleRecord => ({
  id: `p${n++}`,
  at: '2026-12-10T18:00:00Z',
  source: 'lichess',
  rating: 1000,
  themes: ['fork', 'short'],
  solved: true,
  clean: true,
  misses: 0,
  hints: 0,
  seconds: 20,
  ratingAfter: null,
  ...over,
})

describe('puzzle log', () => {
  it('drops broken entries instead of failing', () => {
    expect(parseLog('nonsense')).toEqual([])
    expect(parseLog(JSON.stringify([rec(), { id: 3 }]))).toHaveLength(1)
  })
})

describe('puzzle statistics', () => {
  const log = [
    rec({ ratingAfter: 1000 }),
    rec({ ratingAfter: 1012 }),
    rec({ clean: false, misses: 1, ratingAfter: 1004, themes: ['pin'] }),
    rec({ ratingAfter: 1015, rating: 1250 }),
    rec({ solved: false, clean: false, hints: 2, themes: ['pin'] }),
    rec({ themes: ['pin'] }),
  ]

  it('sums up totals, rate and streaks', () => {
    const o = puzzleOverview(log, new Date('2026-12-10T20:00:00Z'))
    expect(o).toMatchObject({
      attempted: 6,
      solved: 5,
      clean: 4,
      bestStreak: 2,
      currentStreak: 1,
      today: 6,
    })
    expect(o.cleanRate).toBeCloseTo((4 / 6) * 100)
  })

  it('follows the rating and splits by theme and difficulty', () => {
    expect(ratingSeries(log).map((p) => p.rating)).toEqual([1000, 1012, 1004, 1015])
    const themes = themeRows(log)
    expect(themes.map((t) => [t.theme, t.attempts])).toEqual([
      ['fork', 3],
      ['pin', 3],
    ])
    expect(themes.find((t) => t.theme === 'short')).toBeUndefined()
    const bands = difficultyRows(log, 1000)
    expect(bands.find((b) => b.label.startsWith('Schwerer'))?.attempts).toBe(1)
  })

  it('unlocks puzzle achievements', () => {
    const list = puzzleAchievements(log)
    const byId = Object.fromEntries(list.map((a) => [a.id, a]))
    expect(byId['puzzle-solver'].value).toBe(5)
    expect(byId['puzzle-forks'].value).toBe(3)
    expect(byId['puzzle-climb'].value).toBe(chesscomEstimate(1015) - chesscomEstimate(1000))
    expect(byId['puzzle-hard'].value).toBe(1)
    expect(byId['puzzle-hard'].level).toBe(1)
    expect(list.every((a) => a.category === 'Puzzles' || a.category === 'Geheim')).toBe(true)
  })
})
