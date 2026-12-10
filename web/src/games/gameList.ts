import type { Color, GameSummary, Player } from '../api/schema.gen.ts'

export type Outcome = 'win' | 'loss' | 'draw' | 'unknown'

export interface Perspective {
  myColor: Color
  me: Player
  opponent: Player
  outcome: Outcome
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/**
 * The account the list is about: the configured username, or else the one
 * that appears in most games. Null when there is no clear answer.
 */
export function homePlayer(games: readonly GameSummary[], configured?: string): string | null {
  if (configured) return configured
  const counts = new Map<string, number>()
  for (const g of games) {
    for (const name of [g.white.username, g.black.username]) {
      const key = name.toLowerCase()
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
  }
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1])
  if (ranked.length === 0 || ranked[0][1] === ranked[1]?.[1]) return null
  return ranked[0][0]
}

/** The game seen from `me`'s side, or null if `me` did not play in it. */
export function perspective(game: GameSummary, me: string | null): Perspective | null {
  if (!me) return null
  const myColor: Color | null = same(game.white.username, me)
    ? 'white'
    : same(game.black.username, me)
      ? 'black'
      : null
  if (!myColor) return null
  const winner = game.result === '1-0' ? 'white' : game.result === '0-1' ? 'black' : null
  const outcome: Outcome =
    game.result === '1/2-1/2'
      ? 'draw'
      : winner === null
        ? 'unknown'
        : winner === myColor
          ? 'win'
          : 'loss'
  return {
    myColor,
    me: game[myColor],
    opponent: game[myColor === 'white' ? 'black' : 'white'],
    outcome,
  }
}

/** Chess.com time control to a short label: '300' -> '5 min', '180+2' -> '3 | 2', '1/86400' -> '1 Tag'. */
export function timeControlLabel(timeControl: string): string {
  const daily = /^1\/(\d+)$/.exec(timeControl)
  if (daily) {
    const days = Math.round(Number(daily[1]) / 86400)
    return days === 1 ? '1 Tag' : `${days} Tage`
  }
  const [base, increment] = timeControl.split('+').map(Number)
  if (!Number.isFinite(base)) return timeControl
  const minutes = base >= 60 ? `${+(base / 60).toFixed(1)}` : `${base}s`
  return increment ? `${minutes} | ${increment}` : base >= 60 ? `${minutes} min` : minutes
}

const TERMINATION_LABELS: Record<string, string> = {
  checkmate: 'Matt',
  resignation: 'Aufgabe',
  timeout: 'Zeit',
  abandoned: 'Abbruch',
  agreement: 'Einigung',
  stalemate: 'Patt',
  repetition: 'Wiederholung',
  insufficient: 'zu wenig Material',
  timevsinsufficient: 'Zeit, zu wenig Material',
  '50move': '50-Züge-Regel',
}

export const terminationLabel = (termination: string) =>
  TERMINATION_LABELS[termination] ?? termination

/** Full moves from the half-move count, rounded up. */
export const moveCount = (plyCount: number) => Math.ceil(plyCount / 2)
