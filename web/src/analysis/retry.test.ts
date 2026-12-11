import { describe, expect, it } from 'vitest'
import fixture from '../../../contracts/fixtures/game-0001-analysis.json'
import detail from '../../../contracts/fixtures/game-0001-detail.json'
import type { GameAnalysis, GameDetail } from '../api/schema.gen.ts'
import { isSolved, judgeTry, retrySpots, verdictText, type RetrySpot } from './retry.ts'

const game = detail as GameDetail
const analysis = fixture as GameAnalysis

describe('retrySpots', () => {
  it('lists only my bad moves, with the position before them', () => {
    const white = retrySpots(analysis, game.initialFen, game.moves, 'white')
    expect(white.map((s) => [s.ply, s.played.san, s.best.san, s.quality])).toEqual([
      [7, 'Nxe5', 'Nxd4', 'mistake'],
      [9, 'Nxf7', 'Bxf7+', 'blunder'],
    ])
    expect(white[0].fen).toBe(game.moves[5].fenAfter)
    expect(white[1].lineWins.has('c4f7')).toBe(true)
    expect(retrySpots(analysis, game.initialFen, game.moves, 'black').map((s) => s.ply)).toEqual([
      6,
    ])
  })
  it('the best move is worth at least as much as any other line', () => {
    for (const s of retrySpots(analysis, game.initialFen, game.moves, 'white'))
      for (const win of s.lineWins.values()) expect(s.bestWin).toBeGreaterThanOrEqual(win - 0.01)
  })
})

const spot: RetrySpot = {
  ply: 23,
  fen: '8/8/8/8/8/8/8/8 w - - 0 1',
  color: 'white',
  played: { uci: 'h4h8', san: 'Dxh8' },
  best: { uci: 'h4g3', san: 'Dg3' },
  quality: 'blunder',
  lossPlayed: 33,
  bestWin: 41,
  lineWins: new Map([
    ['h4g3', 41],
    ['h4f4', 38],
  ]),
}

describe('judgeTry', () => {
  it('the engine move is best', () => {
    expect(judgeTry(spot, 'h4g3', 41)).toEqual({ verdict: 'best', loss: 0 })
  })
  it('nearly as good counts as solved', () => {
    const r = judgeTry(spot, 'h4f4', 38)
    expect(r.verdict).toBe('good')
    expect(isSolved(r.verdict)).toBe(true)
  })
  it('the game move again is not solved', () => {
    expect(judgeTry(spot, 'h4h8', 8).verdict).toBe('played')
  })
  it('better than the game but not good', () => {
    expect(judgeTry(spot, 'a2a3', 25)).toEqual({ verdict: 'better', loss: 16 })
  })
  it('no improvement', () => {
    expect(judgeTry(spot, 'a2a4', 9).verdict).toBe('worse')
    expect(isSolved('worse')).toBe(false)
  })
  it('a try better than the stored best is not negative loss', () => {
    expect(judgeTry(spot, 'b2b3', 45)).toEqual({ verdict: 'good', loss: 0 })
  })
})

describe('verdictText', () => {
  it('names the game move', () => {
    expect(verdictText('better', spot, 'a3')).toContain('Dxh8')
  })
})

describe('verdictText with notation', () => {
  it('formats both moves', () => {
    const de = (san: string) => san.replace('N', 'S').replace('Q', 'D')
    expect(verdictText('worse', { ...spot, played: { uci: 'c6d4', san: 'Nd4' } }, 'Qh5', de)).toBe(
      'Dh5 hilft nicht – das ist nicht besser als Sd4.',
    )
  })
})
