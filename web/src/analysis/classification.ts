import type { Classification, GameAnalysis } from '../api/schema.gen.ts'
import { qualityAt } from './moveQuality.ts'

/** Classifications that get a mark; `none` stays unmarked. */
export type Mistake = Exclude<Classification, 'none'>

export const MISTAKES: readonly Mistake[] = ['inaccuracy', 'mistake', 'blunder']

/** Standard chess annotation symbols and German labels. */
export const MISTAKE_INFO: Record<Mistake, { symbol: string; label: string }> = {
  inaccuracy: { symbol: '?!', label: 'Ungenauigkeit' },
  mistake: { symbol: '?', label: 'Fehler' },
  blunder: { symbol: '??', label: 'Blunder' },
}

/**
 * Mistake of the move that led to `ply` (1 = White's first move), from the
 * Chess.com-style rating (`moveQuality.ts`); a miss counts as a mistake here.
 */
export function mistakeAt(analysis: GameAnalysis, ply: number): Mistake | undefined {
  const q = qualityAt(analysis, ply)
  if (q === 'miss') return 'mistake'
  return q === 'inaccuracy' || q === 'mistake' || q === 'blunder' ? q : undefined
}

/** Accuracy with one decimal, German style: 79.8 → "79,8 %". */
export function formatAccuracy(value: number): string {
  return `${value.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`
}
