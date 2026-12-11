import type { GameSummary, PlayerProfile } from '../api/schema.gen.ts'
import { perspective, type Perspective } from '../games/gameList.ts'
import { openingName } from '../games/openingName.ts'

/** A game seen from the user's side; only games they played count. */
export interface MyGame {
  game: GameSummary
  side: Perspective
}

/** What the achievements are computed from: the game list and, if loaded, the backend profile. */
export interface Context {
  games: readonly MyGame[]
  profile: PlayerProfile | null
}

export type Category = 'Siege' | 'Ausdauer' | 'Stil' | 'Präzision' | 'Puzzles' | 'Geheim'

/** One achievement; `C` is what it is computed from (games, puzzle log, ...). */
export interface Definition<C = Context> {
  id: string
  icon: string
  title: string
  category: Category
  /** Hidden until the first level is reached. */
  secret?: boolean
  /** What counts, phrased for the next target, e.g. "Gewinne 10 Partien". */
  goal: (target: number) => string
  /** Values to reach, ascending; each one is a level (bronze, silver, gold, ...). */
  tiers: number[]
  value: (ctx: C) => number
}

export interface Achievement {
  id: string
  icon: string
  title: string
  category: Category
  secret: boolean
  /** Current value, e.g. number of wins. */
  value: number
  /** Levels reached, 0 = locked. */
  level: number
  levels: number
  /** Next value to reach; null once every level is reached. */
  next: number | null
  /** Share of the way to the next level, 0..1 (1 when everything is done). */
  progress: number
  /** Text for the next target, or for the last one when everything is done. */
  goal: string
  /** Trophy points earned so far. */
  points: number
}

/** Points per level: bronze, silver, gold, platinum, diamond. */
export const LEVEL_POINTS = [10, 20, 40, 80, 160]
export const LEVEL_NAMES = ['Bronze', 'Silber', 'Gold', 'Platin', 'Diamant']

const wins = (games: readonly MyGame[]) => games.filter((g) => g.side.outcome === 'win')
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** Oldest game first. */
export const chronological = (games: readonly MyGame[]) =>
  [...games].sort((a, b) => a.game.playedAt.localeCompare(b.game.playedAt))

/** Longest run of wins in a row. */
export function longestStreak(games: readonly MyGame[]): number {
  let best = 0
  let run = 0
  for (const { side } of chronological(games)) {
    run = side.outcome === 'win' ? run + 1 : 0
    best = Math.max(best, run)
  }
  return best
}

/** Wins right after a loss. */
function comebacks(games: readonly MyGame[]): number {
  let count = 0
  let lostBefore = false
  for (const { side } of chronological(games)) {
    if (side.outcome === 'win' && lostBefore) count++
    lostBefore = side.outcome === 'loss'
  }
  return count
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

/** Highest own rating minus the first one. */
function ratingGain(games: readonly MyGame[]): number {
  const ratings = chronological(games)
    .map(({ side }) => side.me.rating)
    .filter((r): r is number => r != null)
  return ratings.length < 2 ? 0 : Math.max(0, Math.max(...ratings) - ratings[0])
}

/** Most games on one calendar day (local time). */
function busiestDay(games: readonly MyGame[]): number {
  const counts = new Map<string, number>()
  for (const { game } of games) {
    const day = new Date(game.playedAt).toDateString()
    counts.set(day, (counts.get(day) ?? 0) + 1)
  }
  return Math.max(0, ...counts.values())
}

const hourOf = (g: MyGame) => new Date(g.game.playedAt).getHours()
const bestAccuracy = (profile: PlayerProfile | null) =>
  Math.floor(Math.max(0, ...(profile?.accuracyHistory.map((p) => p.accuracy) ?? [])))

const DEFINITIONS: Definition[] = [
  // --- Siege ---
  {
    id: 'wins',
    icon: '🏆',
    title: 'Sieger',
    category: 'Siege',
    goal: (n) => `Gewinne ${plural(n, 'Partie', 'Partien')}`,
    tiers: [1, 10, 25, 50, 100],
    value: ({ games }) => wins(games).length,
  },
  {
    id: 'checkmates',
    icon: '♚',
    title: 'Mattsetzer',
    category: 'Siege',
    goal: (n) => `Setze ${n}-mal matt`,
    tiers: [1, 5, 15, 30, 60],
    value: ({ games }) => wins(games).filter(({ game }) => game.termination === 'checkmate').length,
  },
  {
    id: 'streak',
    icon: '🔥',
    title: 'Siegesserie',
    category: 'Siege',
    goal: (n) => `Gewinne ${n} Partien in Folge`,
    tiers: [2, 3, 5, 8, 12],
    value: ({ games }) => longestStreak(games),
  },
  {
    id: 'upset',
    icon: '🗡️',
    title: 'Riesentöter',
    category: 'Siege',
    goal: (n) => `Schlage jemanden, der ${n} Punkte über dir steht`,
    tiers: [50, 100, 200, 300],
    value: ({ games }) => biggestUpset(games),
  },
  {
    id: 'comeback',
    icon: '🧗',
    title: 'Stehaufmännchen',
    category: 'Siege',
    goal: (n) => `Gewinne ${plural(n, 'Partie', 'Partien')} direkt nach einer Niederlage`,
    tiers: [1, 5, 15, 30],
    value: ({ games }) => comebacks(games),
  },
  {
    id: 'quick-win',
    icon: '⚡',
    title: 'Kurzer Prozess',
    category: 'Siege',
    goal: (n) => `Gewinne ${plural(n, 'Partie', 'Partien')} in höchstens 20 Zügen`,
    tiers: [1, 3, 10, 25],
    value: ({ games }) => wins(games).filter(({ game }) => game.plyCount <= 40).length,
  },
  {
    id: 'on-time',
    icon: '⏱️',
    title: 'Uhrwerk',
    category: 'Siege',
    goal: (n) => `Gewinne ${plural(n, 'Partie', 'Partien')} auf Zeit`,
    tiers: [1, 5, 10, 25],
    value: ({ games }) => wins(games).filter(({ game }) => game.termination === 'timeout').length,
  },
  {
    id: 'rocket',
    icon: '🚀',
    title: 'Rating-Rakete',
    category: 'Siege',
    goal: (n) => `Steig ${n} Punkte über dein erstes Rating`,
    tiers: [25, 50, 100, 200, 400],
    value: ({ games }) => ratingGain(games),
  },
  // --- Ausdauer ---
  {
    id: 'games',
    icon: '♟️',
    title: 'Fleißig',
    category: 'Ausdauer',
    goal: (n) => `Spiele ${n} Partien`,
    tiers: [10, 25, 50, 100, 250],
    value: ({ games }) => games.length,
  },
  {
    id: 'marathon',
    icon: '🏃',
    title: 'Marathon',
    category: 'Ausdauer',
    goal: (n) => `Spiele ${plural(n, 'Partie', 'Partien')} mit 60 Zügen oder mehr`,
    tiers: [1, 3, 10, 25],
    value: ({ games }) => games.filter(({ game }) => game.plyCount >= 120).length,
  },
  {
    id: 'busy-day',
    icon: '📅',
    title: 'Dauerbrenner',
    category: 'Ausdauer',
    goal: (n) => `Spiele ${n} Partien an einem Tag`,
    tiers: [3, 5, 10, 20],
    value: ({ games }) => busiestDay(games),
  },
  {
    id: 'weekend',
    icon: '🛋️',
    title: 'Wochenendkrieger',
    category: 'Ausdauer',
    goal: (n) => `Spiele ${n} Partien am Wochenende`,
    tiers: [5, 20, 50, 100],
    value: ({ games }) =>
      games.filter(({ game }) => [0, 6].includes(new Date(game.playedAt).getDay())).length,
  },
  // --- Stil ---
  {
    id: 'both-colors',
    icon: '☯️',
    title: 'Allrounder',
    category: 'Stil',
    goal: (n) => `Gewinne je ${plural(n, 'Partie', 'Partien')} mit Weiß und mit Schwarz`,
    tiers: [1, 5, 10, 25],
    value: ({ games }) => {
      const won = wins(games)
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
    category: 'Stil',
    goal: (n) => `Spiele ${n} verschiedene Eröffnungen`,
    tiers: [3, 5, 10, 20, 35],
    value: ({ games }) => new Set(games.map(({ game }) => openingName(game.opening.name))).size,
  },
  {
    id: 'specialist',
    icon: '🎯',
    title: 'Spezialist',
    category: 'Stil',
    goal: (n) => `Gewinne ${n}-mal mit derselben Eröffnung`,
    tiers: [3, 5, 10, 20],
    value: ({ games }) => mostWinsWithOneOpening(games),
  },
  {
    id: 'time-classes',
    icon: '🕰️',
    title: 'Tempowechsler',
    category: 'Stil',
    goal: (n) => `Spiele in ${n} verschiedenen Bedenkzeiten`,
    tiers: [2, 3, 4],
    value: ({ games }) => new Set(games.map(({ game }) => game.timeClass)).size,
  },
  // --- Präzision ---
  {
    id: 'analysed',
    icon: '🔬',
    title: 'Analytiker',
    category: 'Präzision',
    goal: (n) => `Lass ${plural(n, 'Partie', 'Partien')} von Stockfish analysieren`,
    tiers: [1, 5, 20, 50],
    value: ({ games }) => games.filter(({ game }) => game.analysisStatus === 'done').length,
  },
  {
    id: 'precision',
    icon: '💎',
    title: 'Präzisionsarbeit',
    category: 'Präzision',
    goal: (n) => `Spiele eine Partie mit ${n} % Genauigkeit`,
    tiers: [70, 80, 90, 95],
    value: ({ profile }) => bestAccuracy(profile),
  },
  {
    id: 'clean',
    icon: '🧼',
    title: 'Saubere Weste',
    category: 'Präzision',
    goal: (n) => `Spiele ${plural(n, 'Partie', 'Partien')} mit mindestens 85 % Genauigkeit`,
    tiers: [1, 3, 10, 25],
    value: ({ profile }) => profile?.accuracyHistory.filter((p) => p.accuracy >= 85).length ?? 0,
  },
  // --- Geheim ---
  {
    id: 'night-owl',
    icon: '🦉',
    title: 'Nachteule',
    category: 'Geheim',
    secret: true,
    goal: (n) => `Spiele ${plural(n, 'Partie', 'Partien')} zwischen Mitternacht und 5 Uhr`,
    tiers: [1, 5, 15],
    value: ({ games }) => games.filter((g) => hourOf(g) < 5).length,
  },
  {
    id: 'early-bird',
    icon: '🐓',
    title: 'Frühaufsteher',
    category: 'Geheim',
    secret: true,
    goal: (n) => `Spiele ${plural(n, 'Partie', 'Partien')} zwischen 5 und 8 Uhr`,
    tiers: [1, 5, 15],
    value: ({ games }) => games.filter((g) => hourOf(g) >= 5 && hourOf(g) < 8).length,
  },
  {
    id: 'peacemaker',
    icon: '🕊️',
    title: 'Friedensstifter',
    category: 'Geheim',
    secret: true,
    goal: (n) => `Spiele ${plural(n, 'Remis', 'Remis')}`,
    tiers: [1, 3, 10],
    value: ({ games }) => games.filter(({ side }) => side.outcome === 'draw').length,
  },
  {
    id: 'stalemate',
    icon: '🫥',
    title: 'Patt-Künstler',
    category: 'Geheim',
    secret: true,
    goal: (n) => `Beende ${plural(n, 'Partie', 'Partien')} im Patt`,
    tiers: [1, 3],
    value: ({ games }) => games.filter(({ game }) => game.termination === 'stalemate').length,
  },
]

/** The user's games, seen from their side. */
export function myGames(games: readonly GameSummary[], me: string | null): MyGame[] {
  const mine: MyGame[] = []
  for (const game of games) {
    const side = perspective(game, me)
    if (side) mine.push({ game, side })
  }
  return mine
}

/** All game achievements, in a fixed order. */
export const achievements = (ctx: Context): Achievement[] => evaluate(DEFINITIONS, ctx)

/** Levels, progress and points of each definition for the given data. */
export function evaluate<C>(definitions: readonly Definition<C>[], ctx: C): Achievement[] {
  return definitions.map((d) => {
    const value = d.value(ctx)
    const level = d.tiers.filter((t) => value >= t).length
    const next = d.tiers[level] ?? null
    const previous = level > 0 ? d.tiers[level - 1] : 0
    const progress =
      next === null ? 1 : Math.max(0, Math.min(1, (value - previous) / (next - previous)))
    return {
      id: d.id,
      icon: d.icon,
      title: d.title,
      category: d.category,
      secret: d.secret ?? false,
      value,
      level,
      levels: d.tiers.length,
      next,
      progress,
      goal: d.goal(next ?? d.tiers[d.tiers.length - 1]),
      points: LEVEL_POINTS.slice(0, level).reduce((a, b) => a + b, 0),
    }
  })
}

/** Open achievements closest to their next level (secret ones stay hidden). */
export function almostThere(list: readonly Achievement[], count = 3): Achievement[] {
  return list
    .filter((a) => a.next !== null && !(a.secret && a.level === 0) && a.progress > 0)
    .sort((a, b) => b.progress - a.progress)
    .slice(0, count)
}

/** Chess ranks for the trophy points, lowest first. */
export const RANKS = [
  { name: 'Bauer', glyph: '♟', points: 0 },
  { name: 'Springer', glyph: '♞', points: 150 },
  { name: 'Läufer', glyph: '♝', points: 400 },
  { name: 'Turm', glyph: '♜', points: 800 },
  { name: 'Dame', glyph: '♛', points: 1500 },
  { name: 'König', glyph: '♚', points: 2500 },
] as const

export interface RankInfo {
  rank: (typeof RANKS)[number]
  next: (typeof RANKS)[number] | null
  points: number
  /** Share of the way to the next rank, 0..1. */
  progress: number
}

export function rankFor(points: number): RankInfo {
  let i = 0
  while (i + 1 < RANKS.length && points >= RANKS[i + 1].points) i++
  const rank = RANKS[i]
  const next = RANKS[i + 1] ?? null
  const progress = next ? (points - rank.points) / (next.points - rank.points) : 1
  return { rank, next, points, progress }
}
