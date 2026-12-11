import { describe, expect, it } from 'vitest'
import { engineProblem, freeMove, loose } from './freeMove.ts'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

describe('freeMove', () => {
  it('plays a legal move normally', () => {
    const step = freeMove(START, 'e2', 'e4')
    expect(step).toMatchObject({ san: 'e4', free: false })
    expect(step?.fen).toBe('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1')
  })

  it('moves any piece anywhere and passes the turn', () => {
    const step = freeMove(START, 'd1', 'd7')
    expect(step).toMatchObject({ san: 'Qd1xd7', free: true })
    expect(step?.fen).toBe('rnbqkbnr/pppQpppp/8/8/8/8/PPPPPPPP/RNB1KBNR b KQkq - 0 1')
  })

  it('lets the side not to move move, then the other side is to move', () => {
    const step = freeMove(START, 'e7', 'e5')
    expect(step?.fen.split(' ')[1]).toBe('w')
    expect(step?.free).toBe(true)
  })

  it('drops castling rights when king or rook leave home', () => {
    expect(freeMove(START, 'h1', 'h5')?.fen.split(' ')[2]).toBe('Qkq')
    expect(freeMove(START, 'e8', 'e5')?.fen.split(' ')[2]).toBe('KQ')
  })

  it('promotes a pawn reaching the last rank to a queen', () => {
    expect(freeMove(START, 'a2', 'a8')?.fen.startsWith('Qnbqkbnr/')).toBe(true)
  })

  it('refuses capturing a king, an empty square and a pawn onto its own back rank', () => {
    expect(freeMove(START, 'd1', 'e8')).toBeNull()
    expect(freeMove(START, 'e4', 'e5')).toBeNull()
    expect(freeMove('4k3/8/8/8/8/8/P7/4K3 w - - 0 1', 'a2', 'a1')).toBeNull()
  })

  it('keeps chess.js able to load the result', () => {
    const step = freeMove(START, 'g1', 'e5')!
    expect(loose(step.fen).get('e5')).toEqual({ type: 'n', color: 'w' })
  })
})

describe('engineProblem', () => {
  it('accepts normal positions', () => {
    expect(engineProblem(START)).toBeNull()
    expect(engineProblem(freeMove(START, 'g1', 'e5')!.fen)).toBeNull()
  })

  it('explains when the side not to move is in check', () => {
    const fen = '4r1k1/8/8/8/8/8/8/4K3 b - - 0 1'
    expect(engineProblem(fen)).toMatch(/Weiß steht im Schach/)
  })

  it('needs one king per side', () => {
    expect(engineProblem('8/8/8/8/8/8/8/4K3 w - - 0 1')).toMatch(
      /Schwarz braucht genau einen König/,
    )
  })
})
