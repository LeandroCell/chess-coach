import { describe, expect, it } from 'vitest'
import {
  gameStatus,
  legalDests,
  materialInfo,
  moveRows,
  needsPromotion,
  playMove,
  replay,
  type PlayedMove,
} from './game.ts'

/** Plays a sequence of from-to pairs like 'e2e4' and fails the test on an illegal move. */
function play(...uci: string[]): PlayedMove[] {
  return uci.reduce<PlayedMove[]>((moves, m) => {
    const next = playMove(
      moves,
      m.slice(0, 2) as never,
      m.slice(2, 4) as never,
      (m[4] as never) || undefined,
    )
    if (!next) throw new Error(`illegal move ${m}`)
    return next
  }, [])
}

describe('board game logic', () => {
  it('lists the 20 legal moves of the start position by origin square', () => {
    const dests = legalDests(replay([]))
    expect([...dests.values()].flat()).toHaveLength(20)
    expect(dests.get('g1')?.sort()).toEqual(['f3', 'h3'])
    expect(dests.has('e1')).toBe(false)
  })

  it('records SAN and rejects illegal moves', () => {
    const moves = play('e2e4', 'e7e5', 'g1f3')
    expect(moves.map((m) => m.san)).toEqual(['e4', 'e5', 'Nf3'])
    expect(playMove(moves, 'e5', 'e4')).toBeNull()
  })

  it('reports check, then checkmate (fool’s mate)', () => {
    expect(gameStatus(replay(play('e2e4', 'd7d5', 'f1b5')))).toEqual({
      kind: 'playing',
      turn: 'black',
      inCheck: true,
    })
    expect(gameStatus(replay(play('f2f3', 'e7e5', 'g2g4', 'd8h4')))).toEqual({
      kind: 'checkmate',
      winner: 'black',
    })
  })

  it('detects stalemate', () => {
    // Black king a8, white king c6, white queen b1. After Qb6 black is not in check but has no move.
    const fen = 'k7/8/2K5/8/8/8/8/1Q6 w - - 0 1'
    expect(gameStatus(replay([], fen)).kind).toBe('playing')
    const moves = playMove([], 'b1', 'b6', undefined, fen)
    expect(gameStatus(replay(moves!, fen))).toEqual({
      kind: 'draw',
      reason: 'stalemate',
    })
  })

  it('knows when a promotion piece is needed and applies the chosen piece', () => {
    const fen = '8/P6k/8/8/8/8/8/K7 w - - 0 1'
    const chess = replay([], fen)
    expect(needsPromotion(chess, 'a7', 'a8')).toBe(true)
    expect(needsPromotion(chess, 'a1', 'a2')).toBe(false)
    const moves = playMove([], 'a7', 'a8', 'n', fen)
    expect(moves?.[0]).toMatchObject({ san: 'a8=N', promotion: 'n' })
  })

  it('groups moves into numbered rows with their position index', () => {
    expect(moveRows(play('e2e4', 'e7e5', 'g1f3'))).toEqual([
      { number: 1, white: { san: 'e4', ply: 1 }, black: { san: 'e5', ply: 2 } },
      { number: 2, white: { san: 'Nf3', ply: 3 }, black: undefined },
    ])
  })

  it('lists captured pieces and the material lead', () => {
    expect(materialInfo(replay([]))).toEqual({
      captured: { white: [], black: [] },
      lead: { white: 0, black: 0 },
    })
    // 1.e4 d5 2.exd5 Qxd5 3.Nc3 Qxa2 4.Rxa2: white took pawn + queen, black took two pawns.
    const info = materialInfo(replay(play('e2e4', 'd7d5', 'e4d5', 'd8d5', 'b1c3', 'd5a2', 'a1a2')))
    expect(info.captured).toEqual({ white: ['q', 'p'], black: ['p', 'p'] })
    expect(info.lead).toEqual({ white: 8, black: 0 })
  })
})
