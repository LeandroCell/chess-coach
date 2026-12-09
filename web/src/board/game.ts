import { Chess, type Square } from 'chess.js'

// All chess rules come from chess.js (web/CLAUDE.md: no hand-written chess logic).
// This module only adapts chess.js to what the board UI needs.

export type PromotionPiece = 'q' | 'r' | 'b' | 'n'
export type Side = 'white' | 'black'

export interface PlayedMove {
  from: Square
  to: Square
  promotion?: PromotionPiece
  san: string
}

export type GameStatus =
  | { kind: 'playing'; turn: Side; inCheck: boolean }
  | { kind: 'checkmate'; winner: Side }
  | {
      kind: 'draw'
      reason: 'stalemate' | 'insufficient material' | 'threefold repetition' | '50-move rule'
    }

export const toSide = (color: 'w' | 'b'): Side => (color === 'w' ? 'white' : 'black')

/** Rebuilds the position from the start position and the moves played so far. */
export function replay(moves: readonly PlayedMove[], startFen?: string): Chess {
  const chess = new Chess(startFen)
  for (const { from, to, promotion } of moves) chess.move({ from, to, promotion })
  return chess
}

/** Legal target squares per origin square, in the shape chessground expects. */
export function legalDests(chess: Chess): Map<Square, Square[]> {
  const dests = new Map<Square, Square[]>()
  for (const move of chess.moves({ verbose: true })) {
    dests.set(move.from, [...(dests.get(move.from) ?? []), move.to])
  }
  return dests
}

/** True if moving from -> to is a legal pawn move that needs a promotion piece. */
export function needsPromotion(chess: Chess, from: Square, to: Square): boolean {
  return chess
    .moves({ square: from, verbose: true })
    .some((move) => move.to === to && move.promotion !== undefined)
}

/** Returns the new move list, or null if the move is illegal. */
export function playMove(
  moves: readonly PlayedMove[],
  from: Square,
  to: Square,
  promotion?: PromotionPiece,
  startFen?: string,
): PlayedMove[] | null {
  const chess = replay(moves, startFen)
  try {
    const move = chess.move({ from, to, promotion })
    return [
      ...moves,
      { from, to, promotion: move.promotion as PromotionPiece | undefined, san: move.san },
    ]
  } catch {
    return null
  }
}

export function gameStatus(chess: Chess): GameStatus {
  if (chess.isCheckmate())
    return { kind: 'checkmate', winner: toSide(chess.turn() === 'w' ? 'b' : 'w') }
  if (chess.isStalemate()) return { kind: 'draw', reason: 'stalemate' }
  if (chess.isInsufficientMaterial()) return { kind: 'draw', reason: 'insufficient material' }
  if (chess.isThreefoldRepetition()) return { kind: 'draw', reason: 'threefold repetition' }
  if (chess.isDrawByFiftyMoves()) return { kind: 'draw', reason: '50-move rule' }
  return { kind: 'playing', turn: toSide(chess.turn()), inCheck: chess.inCheck() }
}

/** Groups SAN moves into numbered rows: [[1, 'e4', 'e5'], [2, 'Nf3', undefined]]. */
export function moveRows(moves: readonly PlayedMove[]): [number, string, string | undefined][] {
  const rows: [number, string, string | undefined][] = []
  for (let i = 0; i < moves.length; i += 2) rows.push([i / 2 + 1, moves[i].san, moves[i + 1]?.san])
  return rows
}
