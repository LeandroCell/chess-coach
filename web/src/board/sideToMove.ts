import { Chess } from 'chess.js'
import type { Side } from './game.ts'

/**
 * The same position with `side` to move, so the engine can suggest a move for
 * either colour. Passing the turn clears en passant. Returns null when that is
 * not a legal position: the side now to move is in check (the other side could
 * take the king), or the game is already over.
 */
export function fenWithSideToMove(fen: string, side: Side): string | null {
  const chess = new Chess(fen)
  if (chess.isGameOver()) return null
  const turn = side === 'white' ? 'w' : 'b'
  if (chess.turn() === turn) return fen
  if (chess.inCheck()) return null
  const fields = fen.split(' ')
  fields[1] = turn
  fields[3] = '-'
  const flipped = fields.join(' ')
  try {
    return new Chess(flipped).isGameOver() ? null : flipped
  } catch {
    return null
  }
}
