import type { GameSummary } from '../api/schema.gen.ts'
import type { Outcome } from '../games/gameList.ts'
import { chronological, type MyGame } from './achievements.ts'

export type Mode = GameSummary['timeClass']

export const MODES: { id: Mode; label: string; icon: string }[] = [
  { id: 'bullet', label: 'Bullet', icon: '⁍' },
  { id: 'blitz', label: 'Blitz', icon: '⚡' },
  { id: 'rapid', label: 'Rapid', icon: '⏱' },
  { id: 'daily', label: 'Täglich', icon: '☀' },
]

/** Preset periods; null days = whole history. */
export const PERIODS: { id: string; label: string; days: number | null }[] = [
  { id: '7d', label: '7 Tage', days: 7 },
  { id: '30d', label: '30 Tage', days: 30 },
  { id: '90d', label: '3 Monate', days: 90 },
  { id: '1y', label: '1 Jahr', days: 365 },
  { id: 'all', label: 'Gesamt', days: null },
]

export interface RatingPoint {
  /** ISO time of the game. */
  at: string
  rating: number
  outcome: Outcome
  opponent: string
}

/** Own Chess.com rating per game in one mode, oldest first (games without rating skipped). */
export function ratingSeries(games: readonly MyGame[], mode: Mode): RatingPoint[] {
  return chronological(games)
    .filter(({ game, side }) => game.timeClass === mode && side.me.rating != null)
    .map(({ game, side }) => ({
      at: game.playedAt,
      rating: side.me.rating!,
      outcome: side.outcome,
      opponent: side.opponent.username,
    }))
}

/** Modes with at least one game, most played first. */
export function playedModes(
  games: readonly MyGame[],
): { mode: Mode; games: number; rating: number; lastPlayed: string }[] {
  return MODES.map(({ id }) => ({ mode: id, series: ratingSeries(games, id) }))
    .filter(({ series }) => series.length > 0)
    .map(({ mode, series }) => ({
      mode,
      games: series.length,
      rating: series.at(-1)!.rating,
      lastPlayed: series.at(-1)!.at,
    }))
    .sort((a, b) => b.games - a.games)
}

export interface PeriodStats {
  /** Points inside the period, plus the last one before it as the starting value. */
  points: RatingPoint[]
  games: number
  wins: number
  draws: number
  losses: number
  /** Rating at the start of the period (last game before it, else first game in it). */
  start: number | null
  end: number | null
  /** end - start; null without games in the period. */
  change: number | null
  /** Average change per game in the period. */
  perGame: number | null
  high: number | null
  low: number | null
}

const DAY = 24 * 60 * 60 * 1000

/** Rating development in the last `days` days before `now` (null = everything). */
export function periodStats(
  series: readonly RatingPoint[],
  days: number | null,
  now: Date,
): PeriodStats {
  const from = days === null ? -Infinity : now.getTime() - days * DAY
  const inside = series.filter((p) => new Date(p.at).getTime() >= from)
  const before = series.filter((p) => new Date(p.at).getTime() < from).at(-1)
  const points = before ? [before, ...inside] : inside
  const count = (o: Outcome) => inside.filter((p) => p.outcome === o).length
  const start = points[0]?.rating ?? null
  const end = inside.at(-1)?.rating ?? null
  const change = inside.length && start !== null && end !== null ? end - start : null
  const ratings = points.map((p) => p.rating)
  return {
    points,
    games: inside.length,
    wins: count('win'),
    draws: count('draw'),
    losses: count('loss'),
    start,
    end,
    change,
    perGame: change === null ? null : Math.round((change / inside.length) * 10) / 10,
    high: inside.length ? Math.max(...ratings) : null,
    low: inside.length ? Math.min(...ratings) : null,
  }
}

/** The mode of the most recent rated game, shown first. */
export function latestMode(modes: readonly { mode: Mode; lastPlayed: string }[]): Mode | null {
  return [...modes].sort((a, b) => b.lastPlayed.localeCompare(a.lastPlayed))[0]?.mode ?? null
}
