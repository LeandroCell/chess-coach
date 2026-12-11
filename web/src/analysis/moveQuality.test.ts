import { describe, expect, it } from 'vitest'
import fixture from '../../../contracts/fixtures/game-0001-analysis.json'
import type { GameAnalysis } from '../api/schema.gen.ts'
import { classifyGame, isSacrifice, qualityAt, qualityCounts, winPercentOf } from './moveQuality.ts'

const game = fixture as GameAnalysis
/** Deep copy with changes to single moves (index = ply - 1). */
function variant(change: (moves: GameAnalysis['moves']) => void): GameAnalysis {
  const copy = structuredClone(game)
  change(copy.moves)
  return copy
}

describe('winPercentOf', () => {
  it('uses the Lichess formula', () => {
    expect(winPercentOf({ cp: 30 })).toBeCloseTo(52.76, 1)
    expect(winPercentOf({ cp: 5000 })).toBeCloseTo(winPercentOf({ cp: 1000 }))
    expect(winPercentOf({ mate: -2 })).toBeCloseTo(winPercentOf({ cp: -1000 }))
  })
})

describe('classifyGame', () => {
  it('marks opening theory as book', () => {
    expect(qualityAt(game, 1)).toBe('book')
    expect(qualityAt(game, 4)).toBe('book')
  })

  it('uses Chess.com thresholds: 5 / 10 / 20 points', () => {
    expect(qualityAt(game, 6)).toBe('inaccuracy') // 6.4
    expect(qualityAt(game, 7)).toBe('mistake') // 18.6: blunder at Lichess, not at Chess.com
    expect(qualityAt(game, 9)).toBe('blunder') // 40
  })

  it('calls the engine move best', () => {
    expect(qualityAt(game, 8)).toBe('best')
    expect(qualityAt(game, 14)).toBe('best')
    expect(qualityAt(game, 0)).toBeUndefined()
  })

  it('separates excellent and good by the loss', () => {
    const g = variant((m) => {
      m[7].uci = 'd8e7'
      m[7].winPercentLoss = 1.5
      m[9].uci = 'd4c2'
      m[9].winPercentLoss = 4
    })
    expect(qualityAt(g, 8)).toBe('excellent')
    expect(qualityAt(g, 10)).toBe('good')
  })

  it('finds a great move when every other line is much worse', () => {
    const g = variant((m) => {
      m[9].lines[1].eval = { cp: 200 }
    })
    expect(qualityAt(g, 10)).toBe('great')
  })

  it('calls a mistake right after the opponent erred a miss', () => {
    const g = variant((m) => {
      m[7].winPercentLoss = 12
      m[7].winPercent = 52
    })
    expect(qualityAt(g, 8)).toBe('miss')
  })

  it('counts per side', () => {
    const white = qualityCounts(game, 'white')
    expect(white.mistake).toBe(1)
    expect(white.blunder).toBe(1)
    expect(qualityCounts(game, 'black').inaccuracy).toBe(1)
    expect(classifyGame(game)).toHaveLength(game.moves.length)
  })
})

describe('isSacrifice', () => {
  const fen = '4k3/3p4/8/8/8/8/8/3QK3 w - - 0 1'
  it('sees a queen given up for a pawn', () => {
    expect(isSacrifice(fen, ['d1d7', 'e8d7', 'e1e2'], 'white')).toBe(true)
  })
  it('ignores quiet moves', () => {
    expect(isSacrifice(fen, ['e1e2', 'e8f8', 'd1d7'], 'white')).toBe(false)
  })
})
