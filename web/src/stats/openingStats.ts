import type { Color, GameSummary } from '../api/schema.gen.ts'
import { perspective, type Outcome } from '../games/gameList.ts'
import { openingDetail } from '../games/openingName.ts'

export interface Record3 {
  games: number
  wins: number
  draws: number
  losses: number
}

export interface VariationStats extends Record3 {
  /** Variation name, or null for games that only name the family. */
  name: string | null
}

export interface OpeningStats extends Record3 {
  family: string
  /** Games per colour the user had. */
  asWhite: number
  asBlack: number
  /** ISO date of the most recent game. */
  lastPlayed: string
  /** Most played first. */
  variations: VariationStats[]
}

const empty = (): Record3 => ({ games: 0, wins: 0, draws: 0, losses: 0 })

function count(record: Record3, outcome: Outcome) {
  record.games++
  if (outcome === 'win') record.wins++
  else if (outcome === 'draw') record.draws++
  else if (outcome === 'loss') record.losses++
}

/** Share of games won, in whole percent. Null without games. */
export function winRate({ games, wins }: Record3): number | null {
  return games === 0 ? null : Math.round((wins / games) * 100)
}

/**
 * Every opening the user played, from their side, most played first.
 * Games the user did not play in are skipped; `color` limits to one side.
 */
export function openingStats(
  games: readonly GameSummary[],
  me: string | null,
  color?: Color,
): OpeningStats[] {
  const byFamily = new Map<string, OpeningStats & { byVariation: Map<string, VariationStats> }>()
  for (const game of games) {
    const side = perspective(game, me)
    if (!side || side.outcome === 'unknown' || (color && side.myColor !== color)) continue
    const { family, variation } = openingDetail(game.opening.name)
    let stats = byFamily.get(family)
    if (!stats) {
      stats = {
        family,
        ...empty(),
        asWhite: 0,
        asBlack: 0,
        lastPlayed: game.playedAt,
        variations: [],
        byVariation: new Map(),
      }
      byFamily.set(family, stats)
    }
    count(stats, side.outcome)
    if (side.myColor === 'white') stats.asWhite++
    else stats.asBlack++
    if (game.playedAt > stats.lastPlayed) stats.lastPlayed = game.playedAt

    const key = variation ?? ''
    let v = stats.byVariation.get(key)
    if (!v) {
      v = { name: variation, ...empty() }
      stats.byVariation.set(key, v)
    }
    count(v, side.outcome)
  }

  const byGames = (a: Record3, b: Record3) => b.games - a.games || b.wins - a.wins
  return [...byFamily.values()]
    .map(({ byVariation, ...stats }) => ({
      ...stats,
      variations: [...byVariation.values()].sort(byGames),
    }))
    .sort((a, b) => byGames(a, b) || a.family.localeCompare(b.family))
}

export type OpeningSortKey = 'name' | 'games' | 'results' | 'rate' | 'last'
export type SortDir = 'asc' | 'desc'
export interface OpeningSort {
  key: OpeningSortKey
  dir: SortDir
}

const SORT_VALUE: Record<OpeningSortKey, (row: OpeningStats) => number | string> = {
  name: (r) => r.family,
  games: (r) => r.games,
  // Points (win 1, draw ½), so 2 wins rank above 1 win and 1 draw.
  results: (r) => r.wins + r.draws / 2,
  rate: (r) => winRate(r) ?? -1,
  last: (r) => r.lastPlayed,
}

/** Rows sorted by a column; ties go to the more played opening, then by name. */
export function sortOpenings(rows: readonly OpeningStats[], sort: OpeningSort): OpeningStats[] {
  const value = SORT_VALUE[sort.key]
  const sign = sort.dir === 'asc' ? 1 : -1
  return [...rows].sort((a, b) => {
    const x = value(a)
    const y = value(b)
    const main =
      typeof x === 'string' && typeof y === 'string'
        ? x.localeCompare(y, 'de')
        : (x as number) - (y as number)
    return main * sign || b.games - a.games || a.family.localeCompare(b.family, 'de')
  })
}

/** First click on a column sorts ascending, the next click on it descending, and so on. */
export function nextSort(current: OpeningSort | null, key: OpeningSortKey): OpeningSort {
  return current?.key === key && current.dir === 'asc' ? { key, dir: 'desc' } : { key, dir: 'asc' }
}

/**
 * Book moves (SAN) the backend matched for this opening (Lichess opening list,
 * `Opening.line` with `book: true`): the longest line among the games of this
 * family, or of this variation if one is given. Empty if none matched.
 */
export function bookLineFor(
  games: readonly GameSummary[],
  family: string,
  variation: string | null,
): string[] {
  let best: string[] = []
  for (const game of games) {
    const d = openingDetail(game.opening.name)
    if (d.family !== family || (variation && d.variation !== variation)) continue
    const line = game.opening.line.filter((m) => m.book).map((m) => m.san)
    if (line.length > best.length) best = line
  }
  return best
}
