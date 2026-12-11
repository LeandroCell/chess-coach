import { engineProblem, loose } from './freeMove.ts'
import type { Side } from './game.ts'

/**
 * The same position with `side` to move, so the engine can suggest a move for
 * either colour. Passing the turn clears en passant. Returns null when the
 * engine cannot read that position (e.g. the other side is in check and could
 * lose its king, see engineProblem) or the game is already over. After free moves
 * this also rescues a position where the side in check is not the one to move.
 */
export function fenWithSideToMove(fen: string, side: Side): string | null {
  const chess = loose(fen)
  const turn = side === 'white' ? 'w' : 'b'
  if (chess.turn() === turn) return chess.isGameOver() || engineProblem(fen) ? null : fen
  const fields = fen.split(' ')
  fields[1] = turn
  fields[3] = '-'
  const flipped = fields.join(' ')
  return loose(flipped).isGameOver() || engineProblem(flipped) ? null : flipped
}
