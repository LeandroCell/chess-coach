import type { Classification, Color, GameAnalysis } from '../api/schema.gen.ts'

/** Classifications that get a mark; `none` stays unmarked. */
export type Mistake = Exclude<Classification, 'none'>

export const MISTAKES: readonly Mistake[] = ['inaccuracy', 'mistake', 'blunder']

/** Standard chess annotation symbols and German labels. */
export const MISTAKE_INFO: Record<Mistake, { symbol: string; label: string }> = {
  inaccuracy: { symbol: '?!', label: 'Ungenauigkeit' },
  mistake: { symbol: '?', label: 'Fehler' },
  blunder: { symbol: '??', label: 'Patzer' },
}

/** Classification of the move that led to `ply` (1 = White's first move); undefined for none/start. */
export function mistakeAt(analysis: GameAnalysis, ply: number): Mistake | undefined {
  const c = analysis.moves[ply - 1]?.classification
  return c && c !== 'none' ? c : undefined
}

/** How many inaccuracies, mistakes and blunders one side made. */
export function mistakeCounts(analysis: GameAnalysis, color: Color): Record<Mistake, number> {
  const counts: Record<Mistake, number> = { inaccuracy: 0, mistake: 0, blunder: 0 }
  for (const move of analysis.moves) {
    if (move.color === color && move.classification !== 'none') counts[move.classification]++
  }
  return counts
}

/** Accuracy with one decimal, German style: 79.8 → "79,8 %". */
export function formatAccuracy(value: number): string {
  return `${value.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`
}
