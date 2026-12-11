import { describe, expect, it } from 'vitest'
import type { GameAnalysis } from '../api/schema.gen.ts'
import { areaPath, curvePoints, plyAtX, toXY, turningPoints } from './evalCurve.ts'

const move = (ply: number, winPercent: number, winPercentLoss = 0, quality = 'best') => ({
  ply,
  color: ply % 2 ? 'white' : 'black',
  san: '??',
  uci: 'a1a2',
  fenAfter: '',
  bestMove: { uci: 'a1a2', san: '??' },
  lines: [],
  winPercent,
  winPercentLoss,
  quality,
})
const analysis = {
  initialFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  initialWinPercent: 50,
  // The backend rated the losses 25 and 6 as blunder and inaccuracy.
  moves: [move(1, 60), move(2, 20, 25, 'blunder'), move(3, 25, 6, 'inaccuracy'), move(4, 30)],
} as unknown as GameAnalysis

describe('evaluation curve', () => {
  it('has the start position and every move', () => {
    expect(curvePoints(analysis).map((p) => p.white)).toEqual([50, 60, 20, 25, 30])
  })

  it('marks the classified moves as turning points', () => {
    expect(turningPoints(analysis)).toEqual([
      { ply: 2, white: 20, kind: 'blunder' },
      { ply: 3, white: 25, kind: 'inaccuracy' },
    ])
  })

  it('draws White upwards and closes the area at the bottom', () => {
    expect(toXY({ ply: 2, white: 75 }, 4, 200, 80)).toEqual({ x: 100, y: 20 })
    expect(areaPath(curvePoints(analysis), 200, 100)).toBe(
      'M0,100 L0.0,50.0 L50.0,40.0 L100.0,80.0 L150.0,75.0 L200.0,70.0 L200,100 Z',
    )
  })

  it('maps a click to the nearest ply', () => {
    expect(plyAtX(0, 200, 4)).toBe(0)
    expect(plyAtX(60, 200, 4)).toBe(1)
    expect(plyAtX(260, 200, 4)).toBe(4)
  })
})
