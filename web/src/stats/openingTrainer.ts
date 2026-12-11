import { Chess, type Move } from 'chess.js'
import type { Eval } from '../api/schema.gen.ts'
import type { Side } from '../board/game.ts'

/** Side to move after `ply` half-moves from the start position. */
export const sideAt = (ply: number): Side => (ply % 2 === 0 ? 'white' : 'black')

/** Positions and moves along a line (index i = position before move i). */
export function lineSteps(line: readonly string[]): { fen: string; move: Move }[] {
  const chess = new Chess()
  return line.map((san) => {
    const fen = chess.fen()
    return { fen, move: chess.move(san) }
  })
}

const bare = (san: string) => san.replace(/[+#!?]/g, '')

/** Does the played move match the theory move? (SAN without check marks) */
export const sameMove = (played: string, theory: string) => bare(played) === bare(theory)

/** Engine value in pawns from `side`'s view; mates count as ±100. */
export function pawnsFor(value: Eval, side: Side): number {
  const sign = side === 'white' ? 1 : -1
  if (value.mate != null) return (value.mate === 0 ? -1 : Math.sign(value.mate)) * sign * 100
  return ((value.cp ?? 0) * sign) / 100
}

export type Verdict = 'similar' | 'worse' | 'bad'

/** How much the wrong move costs against the theory move (both evaluations after the move). */
export function judgeWrong(
  afterPlayed: Eval,
  afterTheory: Eval,
  side: Side,
): { verdict: Verdict; loss: number } {
  const loss = pawnsFor(afterTheory, side) - pawnsFor(afterPlayed, side)
  return { verdict: loss < 0.3 ? 'similar' : loss < 1 ? 'worse' : 'bad', loss }
}
