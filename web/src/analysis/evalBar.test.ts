import { describe, expect, it } from 'vitest'
import analysis from '../../../contracts/fixtures/game-0001-analysis.json'
import type { GameAnalysis } from '../api/schema.gen.ts'
import { evalAt, evalLeader, formatEval, formatEvalSigned, whiteShare } from './evalBar.ts'

const game = analysis as GameAnalysis

describe('evalAt', () => {
  it('uses the initial evaluation before the first move', () => {
    expect(evalAt(game, 0)).toEqual({ eval: { cp: 30 }, winPercent: 52.8 })
  })

  it('uses the evaluation after the given move', () => {
    expect(evalAt(game, 7)).toEqual({ eval: { cp: -110 }, winPercent: 40 })
  })

  it('returns null past the last move', () => {
    expect(evalAt(game, game.moves.length + 1)).toBeNull()
  })
})

describe('evalLeader', () => {
  it('follows the sign of cp and mate', () => {
    expect(evalLeader({ cp: 0 }, 'black')).toBe('white')
    expect(evalLeader({ cp: -40 }, 'white')).toBe('black')
    expect(evalLeader({ mate: 2 }, 'black')).toBe('white')
    expect(evalLeader({ mate: -3 }, 'white')).toBe('black')
  })

  it('treats mate 0 as a win for the side that just moved', () => {
    expect(evalLeader({ mate: 0 }, 'white')).toBe('black')
    expect(evalLeader({ mate: 0 }, 'black')).toBe('white')
  })
})

describe('formatEval', () => {
  it('shows pawns without sign, mates with M', () => {
    expect(formatEval({ cp: 30 }, 'white')).toBe('0.3')
    expect(formatEval({ cp: -110 }, 'white')).toBe('1.1')
    expect(formatEval({ cp: 1234 }, 'white')).toBe('12')
    expect(formatEval({ mate: -3 }, 'white')).toBe('M3')
    expect(formatEval({ mate: 0 }, 'white')).toBe('0-1')
  })

  it('has a signed variant for tooltips', () => {
    expect(formatEvalSigned({ cp: 30 }, 'white')).toBe('+0.3')
    expect(formatEvalSigned({ cp: -110 }, 'white')).toBe('-1.1')
    expect(formatEvalSigned({ mate: -3 }, 'white')).toBe('#-3')
  })
})

describe('whiteShare', () => {
  it('follows the win probability but keeps a small edge', () => {
    expect(whiteShare({ eval: { cp: 30 }, winPercent: 52.8 }, 'black')).toBe(52.8)
    expect(whiteShare({ eval: { cp: -900 }, winPercent: 1 }, 'white')).toBe(4)
    expect(whiteShare({ eval: { cp: 900 }, winPercent: 99 }, 'white')).toBe(96)
  })

  it('fills the bar completely for a forced mate', () => {
    expect(whiteShare({ eval: { mate: 3 }, winPercent: 100 }, 'white')).toBe(100)
    expect(whiteShare({ eval: { mate: 0 }, winPercent: 0 }, 'white')).toBe(0)
  })
})
