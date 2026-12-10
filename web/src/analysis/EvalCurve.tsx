import type { MouseEvent } from 'react'
import type { GameAnalysis } from '../api/schema.gen.ts'
import { formatSan } from '../settings/settings.ts'
import { useSettings } from '../settings/useSettings.ts'
import { MISTAKE_INFO } from './classification.ts'
import { areaPath, curvePoints, plyAtX, toXY, turningPoints } from './evalCurve.ts'
import './evalCurve.css'

/** Drawing box of the SVG; it is stretched to the chart's real size. */
const W = 600
const H = 100

interface EvalCurveProps {
  analysis: GameAnalysis
  ply: number
  onSelect: (ply: number) => void
}

/**
 * White's win chance over the whole game (light = White, dark = Black), with the
 * turning points as coloured dots. A click jumps to that position.
 */
export function EvalCurve({ analysis, ply, onSelect }: EvalCurveProps) {
  const { settings } = useSettings()
  const points = curvePoints(analysis)
  const last = points.at(-1)?.ply ?? 0
  const turns = turningPoints(analysis)
  const cursor = last === 0 ? 0 : (ply / last) * 100

  const select = (e: MouseEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    onSelect(plyAtX(e.clientX - box.left, box.width, last))
  }

  return (
    <div
      className="eval-curve"
      onClick={select}
      role="slider"
      aria-label="Bewertungskurve, Klick springt zur Stellung"
      aria-valuemin={0}
      aria-valuemax={last}
      aria-valuenow={ply}
      title="Klick springt zur Stellung"
    >
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden>
        <path className="eval-curve-white" d={areaPath(points, W, H)} />
        <line className="eval-curve-mid" x1={0} x2={W} y1={H / 2} y2={H / 2} />
      </svg>
      <span className="eval-curve-cursor" style={{ left: `${cursor}%` }} />
      {turns.map((t) => {
        const { x, y } = toXY(t, last, 100, 100)
        const move = analysis.moves[t.ply - 1]
        return (
          <button
            key={t.ply}
            type="button"
            className={`eval-curve-dot move-${t.kind}${t.ply === ply ? ' current' : ''}`}
            style={{ left: `${x}%`, top: `${y}%` }}
            title={`${move.moveNumber}${move.color === 'white' ? '.' : '…'}${formatSan(move.san, settings.notation)} ${MISTAKE_INFO[t.kind].symbol} ${MISTAKE_INFO[t.kind].label}`}
            aria-label={`${MISTAKE_INFO[t.kind].label} im ${move.moveNumber}. Zug`}
            onClick={(e) => {
              e.stopPropagation()
              onSelect(t.ply)
            }}
          />
        )
      })}
    </div>
  )
}
