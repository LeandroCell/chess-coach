import type { Color, GameAnalysis, GameDetail } from '../api/schema.gen.ts'
import { formatSan } from '../settings/settings.ts'
import { useSettings } from '../settings/useSettings.ts'
import {
  formatAccuracy,
  MISTAKE_INFO,
  MISTAKES,
  mistakeAt,
  mistakeCounts,
} from './classification.ts'
import './analysis.css'

interface AnalysisSummaryProps {
  game: GameDetail
  analysis: GameAnalysis
  /** Shown position: 0 = start, n = after the n-th move. */
  ply: number
}

/** Accuracy and mistake counts per player, plus the engine's verdict on the shown move. */
export function AnalysisSummary({ game, analysis, ply }: AnalysisSummaryProps) {
  const { settings } = useSettings()
  const kind = mistakeAt(analysis, ply)
  const move = analysis.moves[ply - 1]

  const row = (color: Color) => {
    const counts = mistakeCounts(analysis, color)
    return (
      <div className="analysis-player">
        <span className={`analysis-dot dot-${color}`} aria-hidden />
        <span className="analysis-name">{game[color].username}</span>
        <span className="analysis-accuracy" title="Genauigkeit">
          {formatAccuracy(analysis.accuracy[color])}
        </span>
        <span className="analysis-counts">
          {MISTAKES.map((m) => (
            <span
              key={m}
              className={`analysis-count move-${m}${counts[m] === 0 ? ' count-zero' : ''}`}
              title={MISTAKE_INFO[m].label}
            >
              {counts[m]}
              <span className="move-mark">{MISTAKE_INFO[m].symbol}</span>
            </span>
          ))}
        </span>
      </div>
    )
  }

  return (
    <div className="analysis-summary">
      {row('white')}
      {row('black')}
      {kind && move && (
        <p className={`analysis-verdict move-${kind}`}>
          <strong>
            {formatSan(move.san, settings.notation)}
            <span className="move-mark">{MISTAKE_INFO[kind].symbol}</span>
          </strong>{' '}
          {MISTAKE_INFO[kind].label} · besser war{' '}
          <strong>{formatSan(move.bestMove.san, settings.notation)}</strong>
        </p>
      )}
    </div>
  )
}
