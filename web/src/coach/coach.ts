/**
 * The coach opponent on the free board: how strong it plays and what it says.
 * Moves and evaluations always come from Stockfish (backend); this file only
 * decides how often the coach plays the engine's best move and words the facts.
 */
import type { Mistake } from '../analysis/classification.ts'

export const ELO_MIN = 100
export const ELO_MAX = 3000

/** Chess.com-like strength names for the Elo slider. */
const LEVELS: [maxElo: number, label: string][] = [
  [499, 'Anfänger'],
  [899, 'Einsteiger'],
  [1299, 'Mittelstufe'],
  [1699, 'Fortgeschritten'],
  [1999, 'Clubspieler'],
  [2299, 'Experte'],
  [2599, 'Meister'],
  [Infinity, 'Großmeister'],
]

export const strengthLabel = (elo: number) => LEVELS.find(([max]) => elo <= max)![1]

/**
 * Chance to play Stockfish's best move; otherwise the coach plays a random legal move.
 * A stopgap until the backend offers a bot with real strength limits (Stockfish
 * UCI_Elo / Maia), see the proposal for Leo.
 */
const BEST_MOVE_CHANCE: [elo: number, chance: number][] = [
  [100, 0.1],
  [400, 0.3],
  [800, 0.5],
  [1200, 0.7],
  [1600, 0.85],
  [2000, 0.95],
  [2400, 1],
]

export function bestMoveChance(elo: number): number {
  const points = BEST_MOVE_CHANCE
  if (elo <= points[0][0]) return points[0][1]
  for (let i = 1; i < points.length; i++) {
    const [e1, c1] = points[i]
    if (elo <= e1) {
      const [e0, c0] = points[i - 1]
      return c0 + ((c1 - c0) * (elo - e0)) / (e1 - e0)
    }
  }
  return 1
}

/** The coach's move in UCI: the engine's best move or, by chance, another legal one. */
export function pickBotMove(
  legal: readonly string[],
  best: string | null,
  elo: number,
  random: () => number = Math.random,
): string {
  if (best && legal.includes(best) && random() < bestMoveChance(elo)) return best
  const others = legal.filter((m) => m !== best)
  const pool = others.length > 0 ? others : legal
  return pool[Math.floor(random() * pool.length)]
}

/**
 * Win chance the mover gave away, in percentage points (White's winPercent before
 * and after the move). Thresholds as in docs/analysis-notes.md (5 / 10 / 15).
 */
export function classifyMove(
  before: number,
  after: number,
  mover: 'white' | 'black',
): Mistake | null {
  const loss = Math.max(0, mover === 'white' ? before - after : after - before)
  if (loss >= 15) return 'blunder'
  if (loss >= 10) return 'mistake'
  if (loss >= 5) return 'inaccuracy'
  return null
}

const PIECE_NAMES: Record<string, string> = {
  p: 'Bauern',
  n: 'Springer',
  b: 'Läufer',
  r: 'Turm',
  q: 'Dame',
  k: 'König',
}

/** Rotate through phrasings so the coach does not repeat itself every move. */
const pick = (options: readonly string[], n: number) => options[n % options.length]

export const coachSays = {
  greet: (elo: number, color: 'white' | 'black') =>
    `Hi! Ich spiele heute mit etwa ${elo} Elo (${strengthLabel(elo)}). Du hast ${
      color === 'white' ? 'Weiß und fängst an' : 'Schwarz, ich fange an'
    }. Wenn du nicht weiterweißt: frag nach einem Tipp.`,
  best: (san: string, n: number) =>
    pick(
      [
        `${san}, genau das hätte Stockfish auch gespielt.`,
        `Stark! ${san} ist der beste Zug.`,
        `${san}: Top-Zug.`,
      ],
      n,
    ),
  good: (n: number) => pick(['Guter Zug.', 'Solide.', 'Passt.', 'Sauber gespielt.'], n),
  mistake: (kind: Mistake, san: string, bestSan: string) =>
    ({
      inaccuracy: `${san} ist etwas ungenau. Besser war ${bestSan}.`,
      mistake: `Hm, ${san} war ein Fehler. Stärker war ${bestSan}.`,
      blunder: `Autsch, ${san} ist ein Patzer! ${bestSan} hätte die Stellung gehalten.`,
    })[kind],
  botMove: (san: string, n: number) =>
    pick([`Ich spiele ${san}.`, `${san}. Du bist dran.`, `Mein Zug: ${san}.`], n),
  hintPiece: (piece: string, square: string) =>
    `Tipp: Schau dir deinen ${PIECE_NAMES[piece] ?? 'Stein'} auf ${square} an.`,
  hintMove: (san: string) => `Am stärksten ist hier ${san}.`,
  takeBack: 'Okay, wir nehmen das zurück. Versuch es nochmal!',
  win: 'Glückwunsch, du hast mich mattgesetzt! 🎉',
  loss: 'Schachmatt. Diesmal hab ich gewonnen. Revanche?',
  draw: 'Remis! Gut gekämpft.',
  resign: 'Du hast aufgegeben. Beim nächsten Mal klappt es!',
}
