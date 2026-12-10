import { Chess } from 'chess.js'
import type { Eval } from '../api/schema.gen.ts'
import { evaluatePosition } from '../analysis/evaluate.ts'

export interface EngineLine {
  /** Evaluation of the start position, White's view. */
  eval: Eval
  /** Best moves from the start position on, SAN. */
  san: string[]
}

/**
 * Engine line of a few plies, built from the backend's best move per position
 * (`POST /api/evaluate` has no principal variation). Each step is cached.
 */
export async function engineLine(fen: string, plies = 3): Promise<EngineLine> {
  const first = await evaluatePosition(fen)
  const san: string[] = []
  const chess = new Chess(fen)
  let best = first.bestMove
  while (best && san.length < plies) {
    try {
      chess.move(best.san)
    } catch {
      break
    }
    san.push(best.san)
    if (chess.isGameOver() || san.length >= plies) break
    best = (await evaluatePosition(chess.fen())).bestMove
  }
  return { eval: first.eval, san }
}
