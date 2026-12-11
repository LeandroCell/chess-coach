import { Chess, type Square } from 'chess.js'
import type { GameMove } from '../api/schema.gen.ts'
import { materialInfo, toSide, type MaterialInfo, type Side } from '../board/game.ts'

/**
 * Helpers for replaying an imported game. Positions come from the backend
 * (`fenAfter`) and from chess.js, never from our own chess logic.
 */

/** Starting time in seconds from a Chess.com time control: "300" or "180+2". Null for daily games ("1/86400"). */
export function startSeconds(timeControl: string): number | null {
  if (timeControl.includes('/')) return null
  const base = Number(timeControl.split('+')[0])
  return Number.isFinite(base) && base > 0 ? base : null
}

/** Board position after `ply` half-moves (0 = start position). */
export function fenAt(initialFen: string, moves: readonly GameMove[], ply: number): string {
  return ply === 0 ? initialFen : moves[ply - 1].fenAfter
}

/** chess.js game after `ply` half-moves, with history (for captured pieces and check). */
export function chessAt(initialFen: string, moves: readonly GameMove[], ply: number): Chess {
  const chess = new Chess(initialFen)
  for (const move of moves.slice(0, ply)) chess.move(move.san)
  return chess
}

/** Squares of the move that led to `ply`, for the last-move highlight. */
export function lastMoveAt(moves: readonly GameMove[], ply: number): [Square, Square] | undefined {
  const uci = moves[ply - 1]?.uci
  return uci ? [uci.slice(0, 2) as Square, uci.slice(2, 4) as Square] : undefined
}

/**
 * Clock of each side after `ply`: the remaining time recorded with that side's
 * latest move so far, or the starting time before its first move.
 */
export function clocksAt(
  moves: readonly GameMove[],
  ply: number,
  start: number | null,
): Record<Side, number | null> {
  const clocks: Record<Side, number | null> = { white: start, black: start }
  for (const move of moves.slice(0, ply)) {
    if (move.clockSeconds != null) clocks[move.color] = move.clockSeconds
  }
  return clocks
}

/** "4:58", "0:08.4" under ten seconds, "1:02:03" from one hour. */
export function formatClock(seconds: number): string {
  const s = Math.max(0, seconds)
  if (s < 10) return `0:0${s.toFixed(1)}`
  const total = Math.floor(s)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const sec = String(total % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}

/** Short time spent on a move: "1.3s", "42s", "2:05". */
export function formatSpent(seconds: number): string {
  if (seconds < 10) return `${seconds.toFixed(1)}s`
  if (seconds < 60) return `${Math.round(seconds)}s`
  return formatClock(seconds)
}

export interface ReplayPosition {
  material: MaterialInfo
  turn: Side
  inCheck: boolean
}

/** Material, side to move and check for every ply (0 = start), replaying the game once. */
export function positionsOf(initialFen: string, moves: readonly GameMove[]): ReplayPosition[] {
  const chess = new Chess(initialFen)
  const at = (): ReplayPosition => ({
    material: materialInfo(chess),
    turn: toSide(chess.turn()),
    inCheck: chess.inCheck(),
  })
  const positions = [at()]
  for (const move of moves) {
    chess.move(move.san)
    positions.push(at())
  }
  return positions
}
