import { describe, expect, it } from 'vitest'
import type { GameSummary } from '../api/schema.gen.ts'
import { achievements, myGames } from './achievements.ts'
import { bookLineFor, openingStats, winRate } from './openingStats.ts'

let id = 0
/** A finished game of "me" against "opp"; `won` from me's side, null = draw. */
function game(opening: string, won: boolean | null, extra: Partial<GameSummary> = {}): GameSummary {
  id++
  const meWhite = extra.white?.username !== 'opp'
  return {
    id: `g${id}`,
    source: 'chesscom',
    url: null,
    playedAt: `2026-01-${String(id).padStart(2, '0')}T12:00:00Z`,
    timeControl: '300',
    timeClass: 'blitz',
    white: { username: 'me', rating: 300 },
    black: { username: 'opp', rating: 300 },
    result: won === null ? '1/2-1/2' : won === meWhite ? '1-0' : '0-1',
    termination: 'resignation',
    opening: { eco: null, name: opening, family: null, variation: null, line: [] },
    plyCount: 60,
    analysisStatus: 'none',
    ...extra,
  }
}

const asBlack = { white: { username: 'opp', rating: 300 }, black: { username: 'me', rating: 300 } }

describe('openingStats', () => {
  const games = [
    game('Scotch Game 3...d6', true),
    game('Scotch Game Classical Variation', false),
    game('Scotch Game 3...d6', true),
    game('Scandinavian Defense Modern Variation 3.Nf3 Nxd5', null, asBlack),
    game('Sicilian Defense', true, {
      white: { username: 'x', rating: 1 },
      black: { username: 'y', rating: 1 },
    }),
  ]

  it('groups by family, most played first, only own games', () => {
    const stats = openingStats(games, 'me')
    expect(stats.map((s) => s.family)).toEqual(['Scotch Game', 'Scandinavian Defense'])
    expect(stats[0]).toMatchObject({
      games: 3,
      wins: 2,
      losses: 1,
      draws: 0,
      asWhite: 3,
      asBlack: 0,
    })
  })

  it('splits a family into its variations', () => {
    const scotch = openingStats(games, 'me')[0]
    expect(scotch.variations).toEqual([
      { name: null, games: 2, wins: 2, draws: 0, losses: 0 },
      { name: 'Classical Variation', games: 1, wins: 0, draws: 0, losses: 1 },
    ])
  })

  it('filters by colour', () => {
    expect(openingStats(games, 'me', 'black').map((s) => s.family)).toEqual([
      'Scandinavian Defense',
    ])
  })

  it('computes the win rate in whole percent', () => {
    expect(winRate({ games: 3, wins: 2, draws: 0, losses: 1 })).toBe(67)
    expect(winRate({ games: 0, wins: 0, draws: 0, losses: 0 })).toBeNull()
  })
})

describe('achievements', () => {
  const byId = (games: GameSummary[]) =>
    Object.fromEntries(
      achievements({ games: myGames(games, 'me'), profile: null }).map((a) => [a.id, a]),
    )

  it('is locked without games', () => {
    const a = byId([])
    expect(a.wins).toMatchObject({ value: 0, level: 0, next: 1 })
  })

  it('counts wins, mates and the longest streak', () => {
    const a = byId([
      game('Scotch Game', true, { termination: 'checkmate' }),
      game('Scotch Game', true),
      game('Scotch Game', true),
      game('Scotch Game', false),
      game('Scotch Game', true),
    ])
    expect(a.wins).toMatchObject({ value: 4, level: 1, next: 10 })
    expect(a.checkmates).toMatchObject({ value: 1, level: 1 })
    expect(a.streak).toMatchObject({ value: 3, level: 2, next: 5 })
    expect(a.specialist).toMatchObject({ value: 4, level: 1 })
  })

  it('finds the biggest upset and needs wins with both colours', () => {
    const a = byId([
      game('Scotch Game', true, { black: { username: 'opp', rating: 420 } }),
      game('Pirc Defense', true, asBlack),
    ])
    expect(a.upset.value).toBe(120)
    expect(a['both-colors']).toMatchObject({ value: 1, level: 1 })
  })

  it('reports the last goal once every level is reached', () => {
    const quick = Array.from({ length: 25 }, () => game('Scotch Game', true, { plyCount: 30 }))
    expect(byId(quick)['quick-win']).toMatchObject({ level: 4, next: null })
  })
})

describe('bookLineFor', () => {
  const move = (san: string, book = true) => ({ uci: '', san, book })
  const withLine = (name: string, line: ReturnType<typeof move>[]) => {
    const g = game(name, true)
    return { ...g, opening: { ...g.opening, line } }
  }
  const games = [
    withLine('Italian Game', [move('e4'), move('e5'), move('Nf3'), move('Nc6', false)]),
    withLine('Italian Game: Two Knights Defense', [
      move('e4'),
      move('e5'),
      move('Nf3'),
      move('Nc6'),
      move('Bc4'),
      move('Nf6'),
    ]),
    withLine('Caro-Kann Defense', []),
  ]

  it('takes the longest book line of the family, without engine moves', () => {
    expect(bookLineFor(games, 'Italian Game', null)).toEqual([
      'e4',
      'e5',
      'Nf3',
      'Nc6',
      'Bc4',
      'Nf6',
    ])
    expect(bookLineFor(games.slice(0, 1), 'Italian Game', null)).toEqual(['e4', 'e5', 'Nf3'])
  })

  it('is empty without a matched line', () => {
    expect(bookLineFor(games, 'Caro-Kann Defense', null)).toEqual([])
    expect(bookLineFor(games, 'Sicilian Defense', null)).toEqual([])
  })
})
