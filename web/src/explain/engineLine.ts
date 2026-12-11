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
 * Engine line of a few plies from one `POST /api/evaluate`: its main line (`pv`,
 * up to 6 plies). chess.js only replays it to keep the legal part. Only if the
 * backend sends no main line, the line is built from the best move per position.
 */
export async function engineLine(fen: string, plies = 3): Promise<EngineLine> {
  const first = await evaluatePosition(fen)
  const chess = new Chess(fen)
  const san: string[] = []
  if (first.pv.length > 0) {
    for (const move of first.pv.slice(0, plies)) {
      try {
        chess.move(move.san)
      } catch {
        break
      }
      san.push(move.san)
    }
    return { eval: first.eval, san }
  }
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
