import { describe, expect, it } from 'vitest'
import attemptContinue from '../../../contracts/fixtures/puzzle-attempt-continue.json'
import attemptSolved from '../../../contracts/fixtures/puzzle-attempt-solved.json'
import attemptFailed from '../../../contracts/fixtures/puzzle-attempt-failed.json'
import next from '../../../contracts/fixtures/puzzle-next.json'
import type { Puzzle, PuzzleAttemptResult } from '../api/schema.gen.ts'
import {
  applyResult,
  playerMoved,
  positionAfter,
  solutionSan,
  startPuzzle,
  themeLabels,
  triggerPlayed,
} from './puzzle.ts'

const puzzle = next as Puzzle

describe('puzzle flow', () => {
  it('plays the opponent trigger first, then the player is to move', () => {
    const s = triggerPlayed(startPuzzle(puzzle))
    expect(s).toMatchObject({ phase: 'solving', line: ['h1f1'], playerMoves: [] })
    expect(positionAfter(puzzle.fen, s.line).turn()).toBe('b')
  })

  it('continues with the opponent reply and sends only player moves', () => {
    let s = playerMoved(triggerPlayed(startPuzzle(puzzle)), 'g2e4')
    expect(s.phase).toBe('checking')
    s = applyResult(s, attemptContinue as PuzzleAttemptResult)
    expect(s).toMatchObject({
      phase: 'solving',
      line: ['h1f1', 'g2e4', 'c4e2'],
      playerMoves: ['g2e4'],
    })
  })

  it('ends solved or failed with solution and rating change', () => {
    const s = playerMoved(triggerPlayed(startPuzzle(puzzle)), 'g2e4')
    expect(applyResult(s, attemptSolved as PuzzleAttemptResult)).toMatchObject({
      phase: 'solved',
      ratingChange: { before: 1500, after: 1512.4 },
    })
    expect(applyResult(s, attemptFailed as PuzzleAttemptResult).phase).toBe('failed')
  })

  it('shows the solution in SAN after the trigger', () => {
    expect(solutionSan(puzzle.fen, puzzle.opponentMove, ['g2e4', 'c4e2', 'd4f3'])).toEqual([
      'Qxe4+',
      'Be2',
      'Nf3#',
    ])
  })

  it('names themes in German and hides length tags', () => {
    expect(themeLabels(['mateIn2', 'opening', 'short', 'somethingNew'])).toEqual([
      'Matt in 2',
      'Eröffnung',
      'somethingNew',
    ])
  })
})
