/**
 * Move ratings in the style of Chess.com's Game Review (brilliant, great, best,
 * excellent, good, book, inaccuracy, mistake, miss, blunder).
 *
 * Only presentation of the backend's Stockfish analysis: every number comes from
 * `winPercentLoss`, `winPercent` and the MultiPV `lines`; chess.js only replays
 * lines to count material. Thresholds follow Chess.com's help article "How are
 * moves classified?" (Expected Points loss, 0..1): best 0, excellent <= 0.02,
 * good <= 0.05, inaccuracy <= 0.10, mistake <= 0.20, blunder above. We use
 * winPercent / 100 as expected points (Chess.com also adjusts for rating; we do not).
 * Until the backend delivers this (issue #60), it is computed here.
 */
import { Chess } from 'chess.js'
import type { Color, Eval, GameAnalysis } from '../api/schema.gen.ts'
import { PIECE_VALUES } from '../board/game.ts'
import { bookPositions, positionKey } from '../board/openings.ts'

export type Quality =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder'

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

/** Expected-points thresholds in winPercent points (Chess.com × 100). */
const EXCELLENT = 2
const GOOD = 5
const INACCURACY = 10
const MISTAKE = 20
/** Best move counts as "best" up to this rounding noise. */
const BEST_NOISE = 0.5
/** Great: the second-best engine line is at least this much worse. */
const ONLY_MOVE_GAP = 15
/** Miss: the opponent's previous move gave away at least this much. */
const PUNISHABLE = 10
/** Brilliant: not already completely winning before, and still fine after. */
const ALREADY_WINNING = 90
const STILL_FINE = 45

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

const forMover = (whiteWin: number, color: Color) => (color === 'white' ? whiteWin : 100 - whiteWin)

function materialFor(chess: Chess, color: Color): number {
  const c = color === 'white' ? 'w' : 'b'
  let sum = 0
  for (const row of chess.board())
    for (const sq of row) if (sq) sum += (sq.color === c ? 1 : -1) * PIECE_VALUES[sq.type]
  return sum
}

/**
 * Piece sacrifice along the engine line that starts with the played move: after
 * the opponent's reply and after our next move we are still at least two pawns
 * down compared with before the move.
 */
export function isSacrifice(fenBefore: string, pv: readonly string[], color: Color): boolean {
  if (pv.length < 3) return false
  const chess = new Chess(fenBefore)
  const start = materialFor(chess, color)
  const after: number[] = []
  try {
    for (const uci of pv.slice(0, 4)) {
      chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
      after.push(materialFor(chess, color))
    }
  } catch {
    return false
  }
  const down = (i: number) => after[i] === undefined || after[i] <= start - 2
  return after[1] <= start - 2 && down(2) && down(3)
}

const cache = new WeakMap<GameAnalysis, (Quality | undefined)[]>()

/** Rating of every move, index = ply - 1. */
export function classifyGame(analysis: GameAnalysis): (Quality | undefined)[] {
  const known = cache.get(analysis)
  if (known) return known
  const book = bookPositions()
  const chess = new Chess(analysis.initialFen)
  let inBook = true
  let fenBefore = analysis.initialFen
  const result = analysis.moves.map((move, i) => {
    const loss = move.winPercentLoss
    try {
      chess.move(move.san)
    } catch {
      inBook = false
    }
    inBook = inBook && book.has(positionKey(chess.fen()))
    const before = fenBefore
    fenBefore = move.fenAfter
    if (inBook && loss < GOOD) return 'book'

    const prev = analysis.moves[i - 1]
    const opponentErred = prev !== undefined && prev.winPercentLoss >= PUNISHABLE
    const afterMover = forMover(move.winPercent, move.color)
    if (loss >= INACCURACY && opponentErred && afterMover >= 35) return 'miss'
    if (loss >= MISTAKE) return 'blunder'
    if (loss >= INACCURACY) return 'mistake'
    if (loss >= GOOD) return 'inaccuracy'

    if (loss <= EXCELLENT) {
      const own = move.lines.find((l) => l.pv[0] === move.uci)
      const beforeMover = afterMover + loss
      if (
        own &&
        beforeMover < ALREADY_WINNING &&
        afterMover >= STILL_FINE &&
        isSacrifice(before, own.pv, move.color)
      )
        return 'brilliant'
      const second = move.lines.find((l) => l.rank === 2)
      const isBest = move.uci === move.bestMove.uci || loss <= BEST_NOISE
      if (
        isBest &&
        second &&
        beforeMover - forMover(winPercentOf(second.eval), move.color) >= ONLY_MOVE_GAP &&
        afterMover >= STILL_FINE
      )
        return 'great'
      if (isBest) return 'best'
      return 'excellent'
    }
    return 'good'
  })
  cache.set(analysis, result)
  return result
}

/** Rating of the move that led to `ply` (1 = White's first move). */
export function qualityAt(analysis: GameAnalysis, ply: number): Quality | undefined {
  return ply > 0 ? classifyGame(analysis)[ply - 1] : undefined
}

/** How often each rating occurs for one side. */
export function qualityCounts(analysis: GameAnalysis, color: Color): Record<Quality, number> {
  const counts = Object.fromEntries(QUALITIES.map((q) => [q, 0])) as Record<Quality, number>
  classifyGame(analysis).forEach((q, i) => {
    if (q && analysis.moves[i].color === color) counts[q]++
  })
  return counts
}
