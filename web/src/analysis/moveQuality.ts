/**
 * Move ratings in the style of Chess.com's Game Review (brilliant, great, best,
 * excellent, good, book, inaccuracy, mistake, miss, blunder).
 *
 * The backend rates every move (`AnalyzedMove.quality`, backend/analysis/quality.py)
 * and counts them per side (`GameAnalysis.qualityCounts`); this file only names,
 * orders and colours them.
 */
import type { Color, Eval, GameAnalysis, MoveQuality } from '../api/schema.gen.ts'

/** The backend's rating names (contract `MoveQuality`). */
export type Quality = MoveQuality

/** Order of the review table, best first. */
export const QUALITIES: readonly Quality[] = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
]

export const QUALITY_INFO: Record<
  Quality,
  { symbol: string; label: string; hint: string; verdict: string }
> = {
  brilliant: {
    symbol: '!!',
    label: 'Brillant',
    hint: 'Starkes Opfer, das sich lohnt',
    verdict: 'ist brillant!',
  },
  great: {
    symbol: '!',
    label: 'Großartig',
    hint: 'Der einzige gute Zug oder die Wende',
    verdict: 'ist großartig!',
  },
  best: {
    symbol: '★',
    label: 'Bester Zug',
    hint: 'Genau der Engine-Zug',
    verdict: 'ist der beste Zug',
  },
  excellent: {
    symbol: '✔',
    label: 'Exzellent',
    hint: 'Fast so gut wie der beste',
    verdict: 'ist exzellent',
  },
  good: { symbol: '✓', label: 'Gut', hint: 'Solide, kaum Verlust', verdict: 'ist gut' },
  book: { symbol: '📖', label: 'Buchzug', hint: 'Eröffnungstheorie', verdict: 'ist ein Buchzug' },
  inaccuracy: {
    symbol: '?!',
    label: 'Ungenauigkeit',
    hint: 'Etwas verschenkt',
    verdict: 'ist eine Ungenauigkeit',
  },
  mistake: {
    symbol: '?',
    label: 'Fehler',
    hint: 'Deutlich verschlechtert',
    verdict: 'ist ein Fehler',
  },
  miss: {
    symbol: '✕',
    label: 'Verpasst',
    hint: 'Gegnerfehler nicht bestraft',
    verdict: 'verpasst eine Chance',
  },
  blunder: { symbol: '??', label: 'Patzer', hint: 'Schwerer Fehler', verdict: 'ist ein Patzer' },
}

/** Ratings that are worth an explanation of the better move. */
export const BAD: ReadonlySet<Quality> = new Set(['inaccuracy', 'mistake', 'miss', 'blunder'])

/** Ratings worth a badge in the move list; the rest stay quiet so the moves stand out. */
export const NOTABLE: ReadonlySet<Quality> = new Set(['brilliant', 'great', ...BAD])

/** Lichess win formula (docs/analysis-notes.md): cp clamped to ±1000, mate = ±1000. */
export function winPercentOf(value: Eval): number {
  const cp =
    value.mate != null
      ? value.mate > 0
        ? 1000
        : value.mate < 0
          ? -1000
          : 0
      : Math.max(-1000, Math.min(1000, value.cp ?? 0))
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1)
}

/** Rating of every move from the backend, index = ply - 1. */
export function classifyGame(analysis: GameAnalysis): Quality[] {
  return analysis.moves.map((move) => move.quality)
}

/** Rating of the move that led to `ply` (1 = White's first move). */
export function qualityAt(analysis: GameAnalysis, ply: number): Quality | undefined {
  return ply > 0 ? analysis.moves[ply - 1]?.quality : undefined
}

/** How often each rating occurs for one side, as counted by the backend. */
export function qualityCounts(analysis: GameAnalysis, color: Color): Record<Quality, number> {
  return { ...analysis.qualityCounts[color] }
}
