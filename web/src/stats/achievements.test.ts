import { describe, expect, it } from 'vitest'
import type { GameSummary, PlayerProfile } from '../api/schema.gen.ts'
import { achievements, almostThere, myGames, rankFor } from './achievements.ts'
import { motifName, overview, records } from './records.ts'

const game = (
  i: number,
  result: GameSummary['result'],
  extra: Partial<GameSummary> = {},
  ratings: [number, number] = [500, 520],
): GameSummary => ({
  id: `g${i}`,
  source: 'chesscom',
  url: null,
  playedAt: `2026-11-${String(i + 1).padStart(2, '0')}T14:00:00Z`,
  timeControl: '300',
  timeClass: 'blitz',
  white: { username: 'me', rating: ratings[0] },
  black: { username: `opp${i}`, rating: ratings[1] },
  result,
  termination: 'resignation',
  opening: { eco: 'C50', name: 'Italian Game', family: null, variation: null, line: [] },
  plyCount: 60,
  analysisStatus: 'none',
  ...extra,
})

const games = myGames(
  [
    game(0, '0-1'),
    game(1, '1-0', { termination: 'checkmate', plyCount: 30 }, [510, 700]),
    game(2, '1-0', {}, [530, 500]),
    game(3, '1/2-1/2', { plyCount: 130 }),
  ],
  'me',
)

const profile = {
  accuracyHistory: [
    {
      gameId: 'g1',
      playedAt: '2026-11-02T14:00:00Z',
      timeClass: 'blitz',
      color: 'white',
      accuracy: 91.3,
    },
  ],
} as unknown as PlayerProfile

describe('achievements', () => {
  const list = achievements({ games, profile })
  const get = (id: string) => list.find((a) => a.id === id)!

  it('counts levels, progress and points', () => {
    expect(get('wins')).toMatchObject({ value: 2, level: 1, next: 10, points: 10 })
    expect(get('wins').progress).toBeCloseTo(1 / 9)
    expect(get('comeback').value).toBe(1)
    expect(get('upset').value).toBe(190)
    expect(get('precision')).toMatchObject({ value: 91, level: 3 })
    expect(get('peacemaker')).toMatchObject({ secret: true, level: 1 })
  })

  it('suggests the closest open goals, never hidden secrets', () => {
    const near = almostThere(list)
    expect(near.length).toBeGreaterThan(0)
    expect(near.every((a) => a.next !== null && !(a.secret && a.level === 0))).toBe(true)
    for (let i = 1; i < near.length; i++)
      expect(near[i - 1].progress).toBeGreaterThanOrEqual(near[i].progress)
  })

  it('maps points to chess ranks', () => {
    expect(rankFor(0).rank.name).toBe('Bauer')
    expect(rankFor(400).rank.name).toBe('Läufer')
    expect(rankFor(275).progress).toBeCloseTo(0.5)
    expect(rankFor(9999)).toMatchObject({ next: null, progress: 1 })
  })
})

describe('records', () => {
  it('summarises the games', () => {
    const o = overview(games)
    expect(o).toMatchObject({ games: 4, wins: 2, draws: 1, losses: 1, winRate: 50, bestStreak: 2 })
    expect(o.streak).toBe(0)
    expect(o.ratingHistory).toEqual([500, 510, 530, 500])
    expect(o.peakRating).toBe(530)
  })

  it('finds personal bests', () => {
    const r = records(games, profile)
    expect(r.find((x) => x.id === 'upset')?.value).toBe('+190')
    expect(r.find((x) => x.id === 'fastest')?.value).toBe('15 Züge')
    expect(r.find((x) => x.id === 'longest')?.value).toBe('65 Züge')
    expect(r.find((x) => x.id === 'accuracy')?.value).toBe('91.3 %')
  })

  const fromBackend = {
    ...profile,
    results: {
      total: { wins: 12, draws: 0, losses: 11 },
      white: { wins: 6, draws: 0, losses: 4 },
      black: { wins: 6, draws: 0, losses: 7 },
      byTimeClass: [],
    },
    streaks: { longestWinStreak: 5, currentWinStreak: 0, winsAfterLoss: 7 },
    ratingHistory: [
      { gameId: 'g0', playedAt: '2026-11-01T14:00:00Z', timeClass: 'blitz', rating: 600 },
      { gameId: 'g3', playedAt: '2026-11-04T14:00:00Z', timeClass: 'blitz', rating: 633 },
    ],
    records: {
      highestRating: {
        gameId: 'g3',
        playedAt: '2026-11-04T14:00:00Z',
        timeClass: 'rapid',
        rating: 700,
      },
      strongestOpponentBeaten: {
        gameId: 'g1',
        playedAt: '2026-11-02T14:00:00Z',
        opponent: 'SBrbS',
        rating: 472,
      },
      fastestMate: { gameId: 'g1', playedAt: '2026-11-02T14:00:00Z', moves: 15 },
      longestGame: { gameId: 'g2', playedAt: '2026-11-03T14:00:00Z', moves: 56 },
    },
  } as unknown as PlayerProfile

  it('takes results, streaks and ratings from the profile', () => {
    const o = overview(games, fromBackend)
    expect(o).toMatchObject({
      games: 23,
      wins: 12,
      draws: 0,
      losses: 11,
      winRate: 52,
      bestStreak: 5,
    })
    expect(o).toMatchObject({ rating: 633, peakRating: 700, ratingHistory: [600, 633] })
  })

  it('keeps a losing run from the games, the profile only knows winning runs', () => {
    const lost = myGames([game(0, '1-0'), game(1, '0-1'), game(2, '0-1')], 'me')
    expect(overview(lost, fromBackend).streak).toBe(-2)
  })

  it('adds the backend records and names the opponent from the games', () => {
    const r = records(games, fromBackend)
    expect(r.find((x) => x.id === 'beaten')).toMatchObject({ value: '472' })
    expect(r.find((x) => x.id === 'mate')).toMatchObject({ value: '15 Züge' })
    expect(r.find((x) => x.id === 'mate')?.detail).toContain('gegen opp1')
    expect(r.find((x) => x.id === 'longest')).toMatchObject({ value: '56 Züge' })
    expect(r.find((x) => x.id === 'peak')).toMatchObject({ value: '700' })
  })

  it('names motifs in German', () => {
    expect(motifName('fork')).toBe('Gabel')
    expect(motifName('someNewTheme')).toBe('Some New Theme')
  })
})
