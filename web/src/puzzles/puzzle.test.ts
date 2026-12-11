import { describe, expect, it } from 'vitest'
import attemptContinue from '../../../contracts/fixtures/puzzle-attempt-continue.json'
import attemptSolved from '../../../contracts/fixtures/puzzle-attempt-solved.json'
import attemptFailed from '../../../contracts/fixtures/puzzle-attempt-failed.json'
import next from '../../../contracts/fixtures/puzzle-next.json'
import type { Puzzle, PuzzleAttemptResult } from '../api/schema.gen.ts'
import {
  applyResult,
  chesscomEstimate,
  expectedMove,
  retry,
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

  it('ends solved with the rating change', () => {
    const s = playerMoved(triggerPlayed(startPuzzle(puzzle)), 'g2e4')
    expect(applyResult(s, attemptSolved as PuzzleAttemptResult)).toMatchObject({
      phase: 'solved',
      ratingChange: { before: 1500, after: 1512.4 },
    })
  })

  it('lets the player retry after a wrong move and keeps the first rating change', () => {
    const start = triggerPlayed(startPuzzle(puzzle))
    const missed = applyResult(playerMoved(start, 'g2g3'), attemptFailed as PuzzleAttemptResult)
    expect(missed).toMatchObject({ phase: 'missed', misses: 1, ratingChange: { after: 1488.1 } })
    const again = retry(missed)
    expect(again).toMatchObject({ phase: 'solving', line: ['h1f1'], playerMoves: [] })
    expect(expectedMove(again)).toBe('g2e4')
    const solved = applyResult(playerMoved(again, 'g2e4'), attemptSolved as PuzzleAttemptResult)
    expect(solved).toMatchObject({ phase: 'solved', misses: 1, ratingChange: { after: 1488.1 } })
  })

  it('knows no expected move before the solution arrives', () => {
    expect(expectedMove(triggerPlayed(startPuzzle(puzzle)))).toBeNull()
  })

  it('estimates a Chess.com rating below the Lichess one', () => {
    expect(chesscomEstimate(300)).toBe(100)
    expect(chesscomEstimate(1250)).toBe(800)
    expect(chesscomEstimate(1500)).toBe(1100)
    expect(chesscomEstimate(3200)).toBe(3100)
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
      'Mate in 2',
      'Eröffnung',
      'somethingNew',
    ])
  })
})
