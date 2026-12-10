import { describe, expect, it } from 'vitest'
import analysis from '../../../contracts/fixtures/game-0001-analysis.json'
import type { GameAnalysis } from '../api/schema.gen.ts'
import { formatAccuracy, mistakeAt, mistakeCounts } from './classification.ts'

const game = analysis as GameAnalysis

describe('mistakeAt', () => {
  it('has no mark for the start position or a normal move', () => {
    expect(mistakeAt(game, 0)).toBeUndefined()
    expect(mistakeAt(game, 1)).toBeUndefined()
  })

  it('returns the classification of the move that led to the ply', () => {
    expect(mistakeAt(game, 6)).toBe('inaccuracy')
    expect(mistakeAt(game, 7)).toBe('mistake')
    expect(mistakeAt(game, 9)).toBe('blunder')
  })

  it('has no mark past the end of the game', () => {
    expect(mistakeAt(game, 99)).toBeUndefined()
  })
})

describe('mistakeCounts', () => {
  it('counts per side, using each move’s colour', () => {
    expect(mistakeCounts(game, 'white')).toEqual({ inaccuracy: 0, mistake: 1, blunder: 1 })
    expect(mistakeCounts(game, 'black')).toEqual({ inaccuracy: 1, mistake: 0, blunder: 0 })
  })
})

describe('formatAccuracy', () => {
  it('uses a German decimal comma and one decimal', () => {
    expect(formatAccuracy(79.8)).toBe('79,8 %')
    expect(formatAccuracy(100)).toBe('100,0 %')
  })
})
