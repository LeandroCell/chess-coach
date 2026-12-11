import { describe, expect, it } from 'vitest'
import type { GameSummary } from '../api/schema.gen.ts'
import { myGames } from './achievements.ts'
import { latestMode, periodStats, playedModes, ratingSeries } from './ratings.ts'

const game = (
  day: number,
  mode: GameSummary['timeClass'],
  rating: number,
  won: boolean,
): GameSummary => ({
  id: `g${day}${mode}`,
  source: 'chesscom',
  url: null,
  playedAt: `2026-12-${String(day).padStart(2, '0')}T12:00:00Z`,
  timeControl: '300',
  timeClass: mode,
  white: { username: 'me', rating },
  black: { username: 'opp', rating: 500 },
  result: won ? '1-0' : '0-1',
  termination: 'resignation',
  opening: { eco: null, name: null, family: null, variation: null, line: [] },
  plyCount: 40,
  analysisStatus: 'none',
})

const games = myGames(
  [
    game(1, 'blitz', 300, true),
    game(5, 'blitz', 320, false),
    game(8, 'blitz', 310, true),
    game(9, 'blitz', 330, true),
    game(2, 'rapid', 500, true),
  ],
  'me',
)
const now = new Date('2026-12-10T12:00:00Z')

describe('ratings', () => {
  it('keeps one series per mode, most played mode first', () => {
    expect(ratingSeries(games, 'blitz').map((p) => p.rating)).toEqual([300, 320, 310, 330])
    expect(playedModes(games)).toEqual([
      { mode: 'blitz', games: 4, rating: 330, lastPlayed: '2026-12-09T12:00:00Z' },
      { mode: 'rapid', games: 1, rating: 500, lastPlayed: '2026-12-02T12:00:00Z' },
    ])
    expect(latestMode(playedModes(games))).toBe('blitz')
  })

  it('measures a period from the last rating before it', () => {
    const s = periodStats(ratingSeries(games, 'blitz'), 7, now)
    // Window starts Dec 3: games on Dec 5, 8, 9; start value from Dec 1 (300).
    expect(s).toMatchObject({
      games: 3,
      wins: 2,
      losses: 1,
      start: 300,
      end: 330,
      change: 30,
      perGame: 10,
    })
    expect(s.points).toHaveLength(4)
    expect(s).toMatchObject({ high: 330, low: 300 })
  })

  it('handles empty periods and the whole history', () => {
    expect(periodStats(ratingSeries(games, 'rapid'), 7, now)).toMatchObject({
      games: 0,
      change: null,
    })
    expect(periodStats(ratingSeries(games, 'blitz'), null, now)).toMatchObject({
      games: 4,
      change: 30,
    })
  })
})
