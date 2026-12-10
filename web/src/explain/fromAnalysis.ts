import type { GameAnalysis } from '../api/schema.gen.ts'
import { mistakeAt } from '../analysis/classification.ts'
import { explainMistake } from './explain.ts'

/**
 * Explanation for the move at `ply` of a finished analysis, or null if it was no
 * mistake. The engine lines stored with each move are from the position before it:
 * this move's lines give the best move and its continuation, the next move's lines
 * the refutation of what was played.
 */
export function explainAnalysedMove(
  analysis: GameAnalysis,
  ply: number,
  options: { format?: (san: string) => string; own?: boolean } = {},
): string | null {
  if (!mistakeAt(analysis, ply)) return null
  const move = analysis.moves[ply - 1]
  const best = move?.lines[0]
  if (!move || !best || best.pvSan.length === 0) return null
  const fenBefore = ply === 1 ? analysis.initialFen : analysis.moves[ply - 2].fenAfter
  const refutation = analysis.moves[ply]?.lines[0]?.pvSan ?? []
  return explainMistake({
    fenBefore,
    mover: move.color,
    played: move.san,
    playedLine: refutation,
    best: best.pvSan[0],
    bestLine: best.pvSan.slice(1),
    evalPlayed: move.eval,
    evalBest: best.eval,
    ...options,
  })
}
