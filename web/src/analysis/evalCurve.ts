/**
 * Data for the evaluation curve below the replay: White's win chance per ply,
 * as an SVG path, plus the turning points (inaccuracies, mistakes, blunders).
 * Values come only from the backend's game analysis.
 */
import type { GameAnalysis } from '../api/schema.gen.ts'
import { qualityAt, type Quality } from './moveQuality.ts'

export interface CurvePoint {
  ply: number
  /** White's win chance after this ply, 0..100. */
  white: number
}

export interface TurningPoint extends CurvePoint {
  kind: Quality
}

/** Start position and every move. */
export function curvePoints(analysis: GameAnalysis): CurvePoint[] {
  return [
    { ply: 0, white: analysis.initialWinPercent },
    ...analysis.moves.map((m) => ({ ply: m.ply, white: m.winPercent })),
  ]
}

/** Moves worth a dot: brilliant and great ones, and every inaccuracy, mistake, miss or blunder. */
const MARKED: ReadonlySet<Quality> = new Set([
  'brilliant',
  'great',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
])

export function turningPoints(analysis: GameAnalysis): TurningPoint[] {
  return curvePoints(analysis).flatMap((p) => {
    const kind = qualityAt(analysis, p.ply)
    return kind && MARKED.has(kind) ? [{ ...p, kind }] : []
  })
}

/** Position of a point in a `width` × `height` box; White's chance grows upwards. */
export function toXY(p: CurvePoint, last: number, width: number, height: number) {
  return { x: last === 0 ? 0 : (p.ply / last) * width, y: ((100 - p.white) / 100) * height }
}

/** Area under the curve, closed at the bottom: White's part of the chart. */
export function areaPath(points: readonly CurvePoint[], width: number, height: number): string {
  if (points.length === 0) return ''
  const last = points.at(-1)!.ply
  const line = points.map((p) => {
    const { x, y } = toXY(p, last, width, height)
    return `${x.toFixed(1)},${y.toFixed(1)}`
  })
  return `M0,${height} L${line.join(' L')} L${width},${height} Z`
}

/** Ply nearest to a click at `x` in a chart of `width` with `last` plies. */
export function plyAtX(x: number, width: number, last: number): number {
  if (width <= 0) return 0
  return Math.min(last, Math.max(0, Math.round((x / width) * last)))
}
