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

  it('names motifs in German', () => {
    expect(motifName('fork')).toBe('Gabel')
    expect(motifName('someNewTheme')).toBe('Some New Theme')
  })
})
