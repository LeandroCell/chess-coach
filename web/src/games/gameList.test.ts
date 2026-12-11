import { describe, expect, it } from 'vitest'
import type { GameSummary } from '../api/schema.gen.ts'
import {
  homePlayer,
  moveCount,
  nameMismatch,
  perspective,
  terminationLabel,
  timeControlLabel,
} from './gameList.ts'

const game = (white: string, black: string, result: GameSummary['result']): GameSummary => ({
  id: `${white}-${black}`,
  source: 'chesscom',
  url: null,
  playedAt: '2026-12-01T10:00:00Z',
  timeControl: '600',
  timeClass: 'rapid',
  white: { username: white, rating: 500 },
  black: { username: black, rating: 450 },
  result,
  termination: 'checkmate',
  opening: { eco: null, name: null, family: null, variation: null, line: [] },
  plyCount: 30,
  analysisStatus: 'none',
})

describe('homePlayer', () => {
  it('uses the configured name, spelled as in the games', () => {
    expect(homePlayer([game('JstnChessIl', 'b', '1-0')], 'jstnchessil')).toBe('JstnChessIl')
  })

  it('falls back to the most frequent player when the configured name is in no game', () => {
    const games = [game('JstnChessIl', 'x', '1-0'), game('y', 'JstnChessIl', '0-1')]
    expect(homePlayer(games, 'jstnchessll')).toBe('JstnChessIl')
    expect(nameMismatch(games, 'jstnchessll')).toEqual({
      configured: 'jstnchessll',
      found: 'JstnChessIl',
    })
    expect(nameMismatch(games, 'JSTNCHESSIL')).toBeNull()
  })

  it('keeps the configured name while there is no clear answer', () => {
    expect(homePlayer([], 'Me')).toBe('Me')
    expect(homePlayer([game('a', 'b', '1-0')], 'Me')).toBe('Me')
  })

  it('picks the most frequent player, case-insensitively', () => {
    const games = [game('Me', 'x', '1-0'), game('y', 'me', '0-1'), game('ME', 'z', '1-0')]
    expect(homePlayer(games)?.toLowerCase()).toBe('me')
  })

  it('returns null without a clear answer', () => {
    expect(homePlayer([])).toBeNull()
    expect(homePlayer([game('a', 'b', '1-0')])).toBeNull()
  })
})

describe('perspective', () => {
  it('sees wins, losses and draws from my side', () => {
    expect(perspective(game('me', 'opp', '1-0'), 'ME')).toMatchObject({
      myColor: 'white',
      outcome: 'win',
      opponent: { username: 'opp' },
    })
    expect(perspective(game('me', 'opp', '0-1'), 'me')?.outcome).toBe('loss')
    expect(perspective(game('opp', 'me', '0-1'), 'me')).toMatchObject({
      myColor: 'black',
      outcome: 'win',
    })
    expect(perspective(game('opp', 'me', '1/2-1/2'), 'me')?.outcome).toBe('draw')
    expect(perspective(game('opp', 'me', '*'), 'me')?.outcome).toBe('unknown')
  })

  it('returns null when I did not play or nobody is known', () => {
    expect(perspective(game('a', 'b', '1-0'), 'me')).toBeNull()
    expect(perspective(game('a', 'b', '1-0'), null)).toBeNull()
  })
})

describe('labels', () => {
  it('formats chess.com time controls', () => {
    expect(timeControlLabel('600')).toBe('10 min')
    expect(timeControlLabel('180+2')).toBe('3 | 2')
    expect(timeControlLabel('90+1')).toBe('1.5 | 1')
    expect(timeControlLabel('30')).toBe('30s')
    expect(timeControlLabel('1/86400')).toBe('1 Tag')
    expect(timeControlLabel('1/259200')).toBe('3 Tage')
  })

  it('translates terminations and keeps unknown ones', () => {
    expect(terminationLabel('checkmate')).toBe('Checkmate')
    expect(terminationLabel('something-new')).toBe('something-new')
  })

  it('counts full moves', () => {
    expect(moveCount(14)).toBe(7)
    expect(moveCount(15)).toBe(8)
  })
})
