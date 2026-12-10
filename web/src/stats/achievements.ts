import type { GameSummary } from '../api/schema.gen.ts'
import { perspective, type Perspective } from '../games/gameList.ts'
import { openingName } from '../games/openingName.ts'

/** A game seen from the user's side; only games they played count. */
interface MyGame {
  game: GameSummary
  side: Perspective
}

interface Definition {
  id: string
  icon: string
  title: string
  /** What counts, phrased for the next target, e.g. "Gewinne 10 Partien". */
  goal: (target: number) => string
  /** Values to reach, ascending; each one is a level (bronze, silver, gold, ...). */
  tiers: number[]
  value: (games: readonly MyGame[]) => number
}

export interface Achievement {
  id: string
  icon: string
  title: string
  /** Current value, e.g. number of wins. */
  value: number
  /** Levels reached, 0 = locked. */
  level: number
  levels: number
  /** Next value to reach; null once every level is reached. */
  next: number | null
  /** Text for the next target, or for the last one when everything is done. */
  goal: string
}

const wins = (games: readonly MyGame[]) => games.filter((g) => g.side.outcome === 'win')

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** Longest run of wins in a row, oldest game first. */
function longestStreak(games: readonly MyGame[]): number {
  let best = 0
  let run = 0
  const ordered = [...games].sort((a, b) => a.game.playedAt.localeCompare(b.game.playedAt))
  for (const { side } of ordered) {
    run = side.outcome === 'win' ? run + 1 : 0
    best = Math.max(best, run)
  }
  return best
}

/** Most points the user was rated below an opponent they beat. */
function biggestUpset(games: readonly MyGame[]): number {
  return Math.max(
    0,
    ...wins(games).map(({ side }) =>
      side.opponent.rating != null && side.me.rating != null
        ? side.opponent.rating - side.me.rating
        : 0,
    ),
  )
}

function mostWinsWithOneOpening(games: readonly MyGame[]): number {
  const counts = new Map<string, number>()
  for (const { game } of wins(games)) {
    const name = openingName(game.opening.name)
    counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  return Math.max(0, ...counts.values())
}

const DEFINITIONS: Definition[] = [
  {
    id: 'wins',
    icon: '🏆',
    title: 'Sieger',
    goal: (n) => `Gewinne ${plural(n, 'Partie', 'Partien')}`,
    tiers: [1, 10, 25, 50, 100],
    value: (g) => wins(g).length,
  },
  {
    id: 'checkmates',
    icon: '♚',
    title: 'Mattsetzer',
    goal: (n) => `Setze ${n}-mal matt`,
    tiers: [1, 5, 15, 30],
    value: (g) => wins(g).filter(({ game }) => game.termination === 'checkmate').length,
  },
  {
    id: 'streak',
    icon: '🔥',
    title: 'Siegesserie',
    goal: (n) => `Gewinne ${n} Partien in Folge`,
    tiers: [2, 3, 5, 8],
    value: longestStreak,
  },
  {
    id: 'upset',
    icon: '🗡️',
    title: 'Riesentöter',
    goal: (n) => `Schlage jemanden, der ${n} Punkte über dir steht`,
    tiers: [50, 100, 200, 300],
    value: biggestUpset,
  },
  {
    id: 'both-colors',
    icon: '☯️',
    title: 'Allrounder',
    goal: (n) => `Gewinne je ${plural(n, 'Partie', 'Partien')} mit Weiß und mit Schwarz`,
    tiers: [1, 5, 10, 25],
    value: (g) => {
      const won = wins(g)
      return Math.min(
        won.filter(({ side }) => side.myColor === 'white').length,
        won.filter(({ side }) => side.myColor === 'black').length,
      )
    },
  },
  {
    id: 'openings',
    icon: '📚',
    title: 'Eröffnungs-Sammler',
    goal: (n) => `Spiele ${n} verschiedene Eröffnungen`,
    tiers: [3, 5, 10, 20],
    value: (g) => new Set(g.map(({ game }) => openingName(game.opening.name))).size,
  },
  {
    id: 'specialist',
    icon: '🎯',
    title: 'Spezialist',
    goal: (n) => `Gewinne ${n}-mal mit derselben Eröffnung`,
    tiers: [3, 5, 10, 20],
    value: mostWinsWithOneOpening,
  },
  {
    id: 'quick-win',
    icon: '⚡',
    title: 'Kurzer Prozess',
    goal: (n) => `Gewinne ${plural(n, 'Partie', 'Partien')} in höchstens 20 Zügen`,
    tiers: [1, 3, 10],
    value: (g) => wins(g).filter(({ game }) => game.plyCount <= 40).length,
  },
  {
    id: 'on-time',
    icon: '⏱️',
    title: 'Uhrwerk',
    goal: (n) => `Gewinne ${plural(n, 'Partie', 'Partien')} auf Zeit`,
    tiers: [1, 5, 10],
    value: (g) => wins(g).filter(({ game }) => game.termination === 'timeout').length,
  },
  {
    id: 'marathon',
    icon: '🏃',
    title: 'Marathon',
    goal: (n) => `Spiele ${plural(n, 'Partie', 'Partien')} mit 60 Zügen oder mehr`,
    tiers: [1, 3, 10],
    value: (g) => g.filter(({ game }) => game.plyCount >= 120).length,
  },
  {
    id: 'games',
    icon: '♟️',
    title: 'Fleißig',
    goal: (n) => `Spiele ${n} Partien`,
    tiers: [10, 25, 50, 100, 250],
    value: (g) => g.length,
  },
  {
    id: 'analysed',
    icon: '🔬',
    title: 'Analytiker',
    goal: (n) => `Lass ${plural(n, 'Partie', 'Partien')} von Stockfish analysieren`,
    tiers: [1, 5, 20],
    value: (g) => g.filter(({ game }) => game.analysisStatus === 'done').length,
  },
]

/** All achievements for `me`, in a fixed order. Computed from the game list only. */
export function achievements(games: readonly GameSummary[], me: string | null): Achievement[] {
  const mine: MyGame[] = []
  for (const game of games) {
    const side = perspective(game, me)
    if (side) mine.push({ game, side })
  }
  return DEFINITIONS.map((d) => {
    const value = d.value(mine)
    const level = d.tiers.filter((t) => value >= t).length
    const next = d.tiers[level] ?? null
    return {
      id: d.id,
      icon: d.icon,
      title: d.title,
      value,
      level,
      levels: d.tiers.length,
      next,
      goal: d.goal(next ?? d.tiers[d.tiers.length - 1]),
    }
  })
}
