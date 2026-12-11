/**
 * Retry mode: at your own mistakes from the game analysis, find a better move.
 * Everything is judged from Stockfish numbers (the analysis lines, or a fresh
 * `POST /api/evaluate` of the position after your try); chess.js only replays.
 */
import type { Color, GameAnalysis, GameMove, MoveRef } from '../api/schema.gen.ts'
import { fenAt } from '../games/replay.ts'
import { BAD, classifyGame, winPercentOf, type Quality } from './moveQuality.ts'

export interface RetrySpot {
  /** Ply of the mistake (1 = White's first move); the position is the one before it. */
  ply: number
  fen: string
  color: Color
  played: MoveRef
  best: MoveRef
  quality: Quality
  /** Win chance the mover gave away in the game, in percentage points. */
  lossPlayed: number
  /** Win chance for the mover after the engine's best move (0-100). */
  bestWin: number
  /** Win chance for the mover after each move of the analysis lines, by UCI. */
  lineWins: ReadonlyMap<string, number>
}

/** Within this many points of the best move a try counts as solved (Chess.com "Gut"). */
export const GOOD_ENOUGH = 5

const forMover = (whiteWin: number, color: Color) => (color === 'white' ? whiteWin : 100 - whiteWin)

/** Your inaccuracies, mistakes, misses and blunders, in game order. */
export function retrySpots(
  analysis: GameAnalysis,
  initialFen: string,
  moves: readonly GameMove[],
  myColor: Color,
): RetrySpot[] {
  const qualities = classifyGame(analysis)
  const spots: RetrySpot[] = []
  analysis.moves.forEach((move, i) => {
    const quality = qualities[i]
    if (move.color !== myColor || !quality || !BAD.has(quality)) return
    if (move.bestMove.uci === move.uci) return
    const lineWins = new Map<string, number>()
    for (const line of move.lines) {
      const first = line.pv[0]
      if (first && !lineWins.has(first))
        lineWins.set(first, forMover(winPercentOf(line.eval), move.color))
    }
    const before = forMover(move.winPercent, move.color) + move.winPercentLoss
    spots.push({
      ply: i + 1,
      fen: fenAt(initialFen, moves, i),
      color: move.color,
      played: { uci: move.uci, san: move.san },
      best: move.bestMove,
      quality,
      lossPlayed: move.winPercentLoss,
      bestWin: lineWins.get(move.bestMove.uci) ?? before,
      lineWins,
    })
  })
  return spots
}

/**
 * best: the engine move · good: nearly as good (solved) · played: the game move
 * again · better: better than the game, still not good · worse: no improvement.
 */
export type Verdict = 'best' | 'good' | 'played' | 'better' | 'worse'

export const isSolved = (verdict: Verdict) => verdict === 'best' || verdict === 'good'

/** Win chance for the mover after `uci`, if the analysis already knows it. */
export const knownWin = (spot: RetrySpot, uci: string) => spot.lineWins.get(uci)

/** Judges a try; `moverWinAfter` is the mover's win chance after it (0-100). */
export function judgeTry(
  spot: RetrySpot,
  uci: string,
  moverWinAfter: number,
): { verdict: Verdict; loss: number } {
  if (uci === spot.best.uci) return { verdict: 'best', loss: 0 }
  if (uci === spot.played.uci) return { verdict: 'played', loss: spot.lossPlayed }
  const loss = Math.max(0, spot.bestWin - moverWinAfter)
  if (loss <= GOOD_ENOUGH) return { verdict: 'good', loss }
  // Clearly better than the game move (not just engine noise).
  if (loss < spot.lossPlayed - 2) return { verdict: 'better', loss }
  return { verdict: 'worse', loss }
}

/** Mover's win chance from a position evaluation (White's view) after the try. */
export const moverWin = (whiteWin: number, color: Color) => forMover(whiteWin, color)

/** Feedback text for a verdict. */
export function verdictText(
  verdict: Verdict,
  spot: RetrySpot,
  san: string,
  fmt: (san: string) => string = (s) => s,
): string {
  const played = fmt(spot.played.san)
  san = fmt(san)
  switch (verdict) {
    case 'best':
      return `${san} – genau der Zug von Stockfish!`
    case 'good':
      return `${san} ist auch gut – fast so stark wie der beste Zug.`
    case 'played':
      return `${san} hast du in der Partie gespielt. Such etwas Besseres.`
    case 'better':
      return `${san} ist besser als ${played} in der Partie, aber es gibt noch Stärkeres.`
    case 'worse':
      return `${san} hilft nicht – das ist nicht besser als ${played}.`
  }
}
