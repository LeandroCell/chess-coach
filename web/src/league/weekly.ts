/**
 * The weekly table: the player against nine of our bots (coach/bots.ts). The bots do not
 * solve anything; their points follow from the week and the league alone, so the table
 * looks the same after a reload and nothing has to be stored. Weeks start on Monday.
 */
import { BOTS } from '../coach/bots.ts'

export interface Standing {
  name: string
  face: string
  points: number
  /** 1 = first. */
  place: number
  me: boolean
}

const RIVALS = 9
/** The nine are drawn from this many bots around the league's strength. */
const CANDIDATES = 12
const DAY_MS = 86_400_000

/** Monday 0:00 (local time) of the week `date` is in. */
export function weekStart(date: Date): Date {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7))
  return start
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Local calendar day, e.g. 2026-12-18. */
export const dayId = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

/** A week is named by its Monday. */
export const weekId = (date: Date) => dayId(weekStart(date))

/** When the week with this id ends (next Monday 0:00). */
export function weekEnd(id: string): Date {
  const [year, month, day] = id.split('-').map(Number)
  return new Date(year, month - 1, day + 7)
}

/** Whole days left in the week, today included. */
export function daysLeft(now: Date): number {
  return Math.ceil((weekEnd(weekId(now)).getTime() - now.getTime()) / DAY_MS)
}

/** Seeded random numbers in 0..1 (xmur3 hash into mulberry32). */
function randomFrom(seed: string): () => number {
  let h = 1779033703 ^ seed.length
  for (const c of seed) {
    h = Math.imul(h ^ c.charCodeAt(0), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  return () => {
    h = (h + 0x6d2b79f5) | 0
    let t = Math.imul(h ^ (h >>> 15), 1 | h)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Share of a day's points a bot has by this hour: nothing at night, everything by 22:00. */
const dayShare = (hours: number) => Math.min(1, Math.max(0, (hours - 8) / 14))

function rivals(week: string, league: number, now: Date) {
  const random = randomFrom(`${week}:${league}`)
  const pool = BOTS.slice(league * 3, league * 3 + CANDIDATES)
  while (pool.length > RIVALS) pool.splice(Math.floor(random() * pool.length), 1)
  // Shuffle, so the strongest bot is not always first.
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  const over = now >= weekEnd(week)
  const today = Math.floor((now.getDay() + 6) % 7)
  return pool.map((bot, i) => {
    // From about 60 points for a lazy week to about 620 for a busy one.
    const total = 60 * 1.34 ** i * (0.9 + random() * 0.2)
    const days = Array.from({ length: 7 }, () => 0.15 + random())
    const sum = days.reduce((a, b) => a + b)
    const done = over
      ? sum
      : days.slice(0, today).reduce((a, b) => a + b, 0) +
        days[today] * dayShare(now.getHours() + now.getMinutes() / 60)
    return { name: bot.name, face: bot.face, points: Math.floor((total * done) / sum) }
  })
}

/** The table of a week, best first. With equal points the player is ahead. */
export function standings(week: string, league: number, points: number, now: Date): Standing[] {
  return [
    { name: 'Du', face: '', points, me: true },
    ...rivals(week, league, now).map((r) => ({ ...r, me: false })),
  ]
    .sort((a, b) => b.points - a.points || Number(b.me) - Number(a.me))
    .map((row, i) => ({ ...row, place: i + 1 }))
}

export const myPlace = (table: readonly Standing[]) => table.find((row) => row.me)!.place
