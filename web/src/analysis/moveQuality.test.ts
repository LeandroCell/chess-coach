import { describe, expect, it } from 'vitest'
import fixture from '../../../contracts/fixtures/game-0001-analysis.json'
import type { GameAnalysis } from '../api/schema.gen.ts'
import { classifyGame, qualityAt, qualityCounts, winPercentOf } from './moveQuality.ts'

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
  it('takes every rating from the backend', () => {
    expect(classifyGame(game)).toEqual(game.moves.map((m) => m.quality))
    expect(qualityAt(game, 1)).toBe(game.moves[0].quality)
    expect(qualityAt(game, 0)).toBeUndefined()
    expect(qualityAt(game, 999)).toBeUndefined()
  })

  it('follows a changed rating', () => {
    const changed = variant((moves) => (moves[8].quality = 'miss'))
    expect(qualityAt(changed, 9)).toBe('miss')
  })

  it('counts per side as the backend does', () => {
    expect(qualityCounts(game, 'white')).toEqual(game.qualityCounts.white)
    expect(qualityCounts(game, 'black')).toEqual(game.qualityCounts.black)
  })
})
