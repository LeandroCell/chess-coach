import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import type { GameMove } from '../api/schema.gen.ts'
import {
  chessAt,
  positionsOf,
  clocksAt,
  fenAt,
  formatClock,
  formatSpent,
  lastMoveAt,
  startSeconds,
} from './replay.ts'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

// 1.e4 d5 2.exd5 – real shape of /api/games/{id} moves
const MOVES: GameMove[] = [
  {
    ply: 1,
    moveNumber: 1,
    color: 'white',
    san: 'e4',
    uci: 'e2e4',
    fenAfter: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
    clockSeconds: 298.7,
    timeSpentSeconds: 1.3,
  },
  {
    ply: 2,
    moveNumber: 1,
    color: 'black',
    san: 'd5',
    uci: 'd7d5',
    fenAfter: 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
    clockSeconds: 297.6,
    timeSpentSeconds: 2.4,
  },
  {
    ply: 3,
    moveNumber: 2,
    color: 'white',
    san: 'exd5',
    uci: 'e4d5',
    fenAfter: 'rnbqkbnr/ppp1pppp/8/3P4/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2',
    clockSeconds: null,
    timeSpentSeconds: null,
  },
]

describe('replay helpers', () => {
  it('reads the starting time from the time control', () => {
    expect(startSeconds('300')).toBe(300)
    expect(startSeconds('180+2')).toBe(180)
    expect(startSeconds('1/86400')).toBeNull()
  })

  it('finds position, last move and chess.js state at a ply', () => {
    expect(fenAt(START, MOVES, 0)).toBe(START)
    expect(fenAt(START, MOVES, 2)).toBe(MOVES[1].fenAfter)
    expect(lastMoveAt(MOVES, 0)).toBeUndefined()
    expect(lastMoveAt(MOVES, 3)).toEqual(['e4', 'd5'])
    const chess = chessAt(START, MOVES, 3)
    expect(chess.fen()).toBe(MOVES[2].fenAfter)
    expect(chess.history({ verbose: true }).at(-1)?.captured).toBe('p')
  })

  it('shows each side’s latest clock, starting time before its first move', () => {
    expect(clocksAt(MOVES, 0, 300)).toEqual({ white: 300, black: 300 })
    expect(clocksAt(MOVES, 1, 300)).toEqual({ white: 298.7, black: 300 })
    // A move without clock keeps the previous value.
    expect(clocksAt(MOVES, 3, 300)).toEqual({ white: 298.7, black: 297.6 })
    expect(clocksAt(MOVES, 0, null)).toEqual({ white: null, black: null })
  })

  it('formats clocks and spent times', () => {
    expect(formatClock(298.7)).toBe('4:58')
    expect(formatClock(8.43)).toBe('0:08.4')
    expect(formatClock(3723)).toBe('1:02:03')
    expect(formatSpent(1.3)).toBe('1.3s')
    expect(formatSpent(42.4)).toBe('42s')
    expect(formatSpent(125)).toBe('2:05')
  })
})

describe('positionsOf', () => {
  it('has one entry per ply with turn, check and material', () => {
    const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
    const sans = ['e4', 'f5', 'exf5', 'g5', 'Qh5']
    const chess = new Chess(start)
    const moves = sans.map((san) => {
      const m = chess.move(san)
      return { san, fenAfter: chess.fen(), uci: m.lan } as unknown as GameMove
    })
    const positions = positionsOf(start, moves)
    expect(positions).toHaveLength(6)
    expect(positions[0].turn).toBe('white')
    expect(positions[3].material.captured.white).toEqual(['p'])
    expect(positions[5].inCheck).toBe(true)
  })
})
