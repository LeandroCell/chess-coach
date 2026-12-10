/**
 * Data for the evaluation bar next to the board.
 * All numbers come from the backend's Stockfish analysis; nothing is calculated here
 * except how to draw them.
 */
import type { Eval, GameAnalysis } from '../api/schema.gen.ts'
import type { Side } from '../board/game.ts'

export interface EvalPoint {
  eval: Eval
  /** White's win probability, 0-100. */
  winPercent: number
}

/** Evaluation of the position after `ply` half-moves (0 = start position). */
export function evalAt(analysis: GameAnalysis, ply: number): EvalPoint | null {
  if (ply === 0) return { eval: analysis.initialEval, winPercent: analysis.initialWinPercent }
  const move = analysis.moves[ply - 1]
  return move ? { eval: move.eval, winPercent: move.winPercent } : null
}

/**
 * Who is better. `turn` is the side to move: with mate = 0 that side is checkmated.
 * A dead-equal cp = 0 counts as White, like chess.com.
 */
export function evalLeader(value: Eval, turn: Side): Side {
  if (value.mate != null) {
    if (value.mate === 0) return turn === 'white' ? 'black' : 'white'
    return value.mate > 0 ? 'white' : 'black'
  }
  return (value.cp ?? 0) >= 0 ? 'white' : 'black'
}

/** Text in the bar: "0.3", "2.4", "12", "M3", or "1-0" / "0-1" when mated. */
export function formatEval(value: Eval, turn: Side): string {
  if (value.mate != null) {
    if (value.mate === 0) return evalLeader(value, turn) === 'white' ? '1-0' : '0-1'
    return `M${Math.abs(value.mate)}`
  }
  const pawns = Math.abs(value.cp ?? 0) / 100
  return pawns >= 10 ? pawns.toFixed(0) : pawns.toFixed(1)
}

/** Text with sign for tooltips: "+0.3", "-1.1", "#-3". */
export function formatEvalSigned(value: Eval, turn: Side): string {
  if (value.mate != null) {
    if (value.mate === 0) return formatEval(value, turn)
    return `#${value.mate}`
  }
  const pawns = (value.cp ?? 0) / 100
  return `${pawns >= 0 ? '+' : ''}${pawns.toFixed(1)}`
}

/** Edge kept for the losing side so its color never disappears completely. */
const EDGE = 4

/**
 * White's share of the bar in percent. Follows the win probability; a forced mate
 * fills the bar completely for the side that mates.
 */
export function whiteShare(point: EvalPoint, turn: Side): number {
  if (point.eval.mate != null) return evalLeader(point.eval, turn) === 'white' ? 100 : 0
  return Math.min(100 - EDGE, Math.max(EDGE, point.winPercent))
}
