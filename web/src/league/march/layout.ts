/**
 * Where everything stands in the march of one league: 70 enemies on a board seven files
 * wide, ten per station, the tenth a boss. The player's piece hops from one beaten
 * enemy's square to the next.
 */
import { PUZZLES_PER_STATION, STATIONS_PER_LEAGUE, type PieceCode } from '../leagues.ts'

export const ENEMIES = STATIONS_PER_LEAGUE * PUZZLES_PER_STATION
export const isBoss = (k: number) => k % PUZZLES_PER_STATION === PUZZLES_PER_STATION - 1
export const stationOf = (k: number) =>
  Math.min(STATIONS_PER_LEAGUE - 1, Math.floor(k / PUZZLES_PER_STATION))

export const enemyRow = (k: number) =>
  2 * k + 4 * Math.floor(k / PUZZLES_PER_STATION) + 2 + (isBoss(k) ? 1 : 0)

export function enemyFile(k: number): number {
  if (k < 0) return 0
  const file = isBoss(k) ? 1.4 * Math.sin((k - 1) * 0.62) : 2.2 * Math.sin(k * 0.62)
  return Math.round(file) + 0 // no -0
}

/** Where the player waits before enemy k. */
export const waitRow = (k: number) => enemyRow(k) - (isBoss(k) ? 3 : 2)
export const waitFile = (k: number) => enemyFile(k - 1)

const ARMY: readonly PieceCode[] = ['P', 'P', 'N', 'P', 'B', 'P', 'N', 'R', 'B']
export const enemyPiece = (k: number, boss: PieceCode): PieceCode =>
  isBoss(k) ? boss : ARMY[k % PUZZLES_PER_STATION]

/** Squares of the player's way, as "file,row". */
export const PATH: ReadonlySet<string> = (() => {
  const squares = new Set<string>()
  for (let k = 0; k < ENEMIES; k++) {
    for (let r = waitRow(k); r <= enemyRow(k); r++)
      squares.add(`${r === waitRow(k) ? waitFile(k) : enemyFile(k)},${r}`)
    if (k > 0 && k % PUZZLES_PER_STATION === 0)
      for (let r = enemyRow(k - 1); r <= waitRow(k); r++) squares.add(`${waitFile(k)},${r}`)
  }
  return squares
})()
