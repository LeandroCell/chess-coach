import { describe, expect, it } from 'vitest'
import { fenWithSideToMove } from './sideToMove.ts'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

describe('fenWithSideToMove', () => {
  it('keeps the position when that side is to move', () => {
    expect(fenWithSideToMove(START, 'white')).toBe(START)
  })

  it('passes the turn to the other side and clears en passant', () => {
    const afterE4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1'
    expect(fenWithSideToMove(afterE4, 'white')).toBe(
      'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 1',
    )
  })

  it('refuses when the side to move is in check', () => {
    // 1.e4 d6 2.Bb5+: Black is in check, so White may not "move again".
    const check = 'rnbqkbnr/ppp1pppp/3p4/1B6/4P3/8/PPPP1PPP/RNBQK1NR b KQkq - 1 2'
    expect(fenWithSideToMove(check, 'white')).toBeNull()
    expect(fenWithSideToMove(check, 'black')).toBe(check)
  })

  it('refuses after checkmate', () => {
    const mate = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3'
    expect(fenWithSideToMove(mate, 'black')).toBeNull()
  })
})
