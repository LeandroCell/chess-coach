import type { Color, GameSummary, Player } from '../api/schema.gen.ts'

export type Outcome = 'win' | 'loss' | 'draw' | 'unknown'

export interface Perspective {
  myColor: Color
  me: Player
  opponent: Player
  outcome: Outcome
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/** Spelling of `name` as it appears in the games, or null if it never does. */
function inGames(games: readonly GameSummary[], name: string): string | null {
  for (const g of games)
    for (const player of [g.white.username, g.black.username]) if (same(player, name)) return player
  return null
}

/** The player in most games (spelled as in the games), or null without a clear answer. */
function mostFrequent(games: readonly GameSummary[]): string | null {
  const counts = new Map<string, { name: string; count: number }>()
  for (const g of games)
    for (const name of [g.white.username, g.black.username]) {
      const key = name.toLowerCase()
      const entry = counts.get(key) ?? { name, count: 0 }
      entry.count++
      counts.set(key, entry)
    }
  const ranked = [...counts.values()].sort((a, b) => b.count - a.count)
  if (ranked.length === 0 || ranked[0].count === ranked[1]?.count) return null
  return ranked[0].name
}

/**
 * Who the user is. The configured name wins when it appears in the games
 * (spelled as there); a name that appears nowhere (typo, other browser with
 * other settings) loses to the player in most games, because the imported
 * games are the user's own. Without games the configured name is all there is.
 */
export function homePlayer(games: readonly GameSummary[], configured?: string): string | null {
  const name = configured?.trim()
  if (name) {
    const found = inGames(games, name)
    if (found) return found
  }
  return mostFrequent(games) ?? (name || null)
}

/**
 * The configured name and the one found in the games, when they differ (not
 * only in case), so settings can offer the right one. Null when all is well.
 */
export function nameMismatch(
  games: readonly GameSummary[],
  configured: string | null | undefined,
): { configured: string; found: string } | null {
  const name = configured?.trim()
  if (!name || inGames(games, name)) return null
  const found = mostFrequent(games)
  return found ? { configured: name, found } : null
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
  checkmate: 'Checkmate',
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
