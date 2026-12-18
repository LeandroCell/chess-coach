/** Rules of the two games against the clock: the duel with a bot and the puzzle storm. */
import { BOTS } from '../coach/bots.ts'
import { LEAGUES } from './leagues.ts'
import type { LeaguePuzzle } from './puzzles.ts'

/** Solved puzzles that win a duel. */
export const DUEL_GOAL = 10
export const DUELS_PER_LEAGUE = 4
export const DUELS = BOTS.length

/** The league whose puzzles are played against bot `duel`. */
export const duelLeague = (duel: number) =>
  Math.min(LEAGUES.length - 1, Math.floor(duel / DUELS_PER_LEAGUE))

/**
 * When the bot solves its ten puzzles, in ms after the start. It does not really solve
 * anything: the times are drawn, shorter for stronger bots, with a mistake now and then.
 */
export function botTimeline(duel: number, random: () => number): number[] {
  const league = duelLeague(duel)
  const base = 26 - 3.2 * (duel - league * DUELS_PER_LEAGUE) + 2.5 * league
  let seconds = 0
  return Array.from({ length: DUEL_GOAL }, () => {
    while (random() < 0.1) seconds += base * 0.7
    seconds += base * (0.5 + random())
    return Math.round(seconds * 1000)
  })
}

export const STORM_MS = 180_000
export const STORM_PENALTY_MS = 10_000

/** Extra time for every fifth correct puzzle in a row: 3, 5, 7, then always 10 seconds. */
export const comboBonus = (combo: number) =>
  combo > 0 && combo % 5 === 0 ? ([3, 5, 7][combo / 5 - 1] ?? 10) * 1000 : 0

/** The storm starts one league lower and gets harder with every puzzle. */
export const stormStart = (unlocked: number) => Math.max(0, unlocked - 1)
export const stormTarget = (league: number, played: number) =>
  LEAGUES[league].ratingMin + played * 22

/** One of the unused puzzles closest to the rating; undefined once all are used. */
export function pickNear(
  pool: readonly LeaguePuzzle[],
  used: ReadonlySet<string>,
  rating: number,
  random: () => number,
): LeaguePuzzle | undefined {
  const near = pool
    .filter((p) => !used.has(p.id))
    .sort((a, b) => Math.abs(a.rating - rating) - Math.abs(b.rating - rating))
    .slice(0, 12)
  return near[Math.floor(random() * near.length)]
}

export function shuffled<T>(list: readonly T[], random: () => number): T[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
