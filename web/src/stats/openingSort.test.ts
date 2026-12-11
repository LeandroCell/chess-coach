import { describe, expect, it } from 'vitest'
import { nextSort, sortOpenings, type OpeningStats } from './openingStats.ts'

const row = (family: string, wins: number, draws: number, losses: number, last: string) =>
  ({
    family,
    games: wins + draws + losses,
    wins,
    draws,
    losses,
    asWhite: 0,
    asBlack: 0,
    lastPlayed: last,
    variations: [],
  }) satisfies OpeningStats

const rows = [
  row('Italian Game', 2, 0, 0, '2026-05-05'),
  row("Queen's Pawn Opening", 2, 0, 2, '2026-10-02'),
  row('London System', 0, 0, 1, '2026-04-07'),
  row('French Defense', 1, 0, 0, '2026-04-05'),
]
const names = (sorted: OpeningStats[]) => sorted.map((r) => r.family)

describe('sortOpenings', () => {
  it('sorts by games, win rate, results, date and name', () => {
    expect(names(sortOpenings(rows, { key: 'games', dir: 'desc' }))[0]).toBe("Queen's Pawn Opening")
    expect(names(sortOpenings(rows, { key: 'rate', dir: 'asc' }))).toEqual([
      'London System',
      "Queen's Pawn Opening",
      'Italian Game',
      'French Defense',
    ])
    expect(names(sortOpenings(rows, { key: 'results', dir: 'desc' })).slice(0, 2)).toEqual([
      "Queen's Pawn Opening",
      'Italian Game',
    ])
    expect(names(sortOpenings(rows, { key: 'last', dir: 'desc' }))[0]).toBe("Queen's Pawn Opening")
    expect(names(sortOpenings(rows, { key: 'name', dir: 'asc' }))[0]).toBe('French Defense')
  })

  it('first click ascending, second descending', () => {
    const first = nextSort(null, 'rate')
    expect(first).toEqual({ key: 'rate', dir: 'asc' })
    expect(nextSort(first, 'rate')).toEqual({ key: 'rate', dir: 'desc' })
    expect(nextSort({ key: 'rate', dir: 'desc' }, 'rate')).toEqual({ key: 'rate', dir: 'asc' })
    expect(nextSort({ key: 'rate', dir: 'desc' }, 'games')).toEqual({ key: 'games', dir: 'asc' })
  })
})
