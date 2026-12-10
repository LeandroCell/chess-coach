import { useEffect, useMemo } from 'react'
import type { Color, GameAnalysis, GameDetail } from '../api/schema.gen.ts'
import { explainAnalysedMove } from '../explain/fromAnalysis.ts'
import { SpeakButton } from '../explain/SpeakButton.tsx'
import { speak, stopSpeaking } from '../explain/speech.ts'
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
  /** The user's colour, if they played this game; their face gets marked. */
  myColor?: Color
}

/**
 * Accuracy of both players as two clock faces (white and black), with their
 * mistake counts, plus the engine's verdict on the shown move.
 */
export function AnalysisSummary({ game, analysis, ply, myColor }: AnalysisSummaryProps) {
  const { settings } = useSettings()
  const kind = mistakeAt(analysis, ply)
  const move = analysis.moves[ply - 1]
  const notation = settings.notation
  const explanation = useMemo(
    () =>
      explainAnalysedMove(analysis, ply, {
        format: (san) => formatSan(san, notation),
        own: myColor !== undefined && analysis.moves[ply - 1]?.color === myColor,
      }),
    [analysis, ply, notation, myColor],
  )

  // Read the explanation aloud when stepping onto a mistake.
  useEffect(() => {
    if (settings.speech && explanation) speak(explanation)
  }, [settings.speech, explanation])
  useEffect(() => stopSpeaking, [])

  const face = (color: Color) => {
    const counts = mistakeCounts(analysis, color)
    return (
      <div className={`accuracy-face face-${color}${color === myColor ? ' face-mine' : ''}`}>
        <span className="accuracy-name">{color === myColor ? 'Du' : game[color].username}</span>
        <span className="accuracy-value" title="Genauigkeit">
          {formatAccuracy(analysis.accuracy[color])}
        </span>
        <span className="accuracy-counts">
          {MISTAKES.map((m) => (
            <span
              key={m}
              className={`accuracy-count move-${m}${counts[m] === 0 ? ' count-zero' : ''}`}
              title={`${counts[m]} × ${MISTAKE_INFO[m].label}`}
            >
              <span className="move-mark">{MISTAKE_INFO[m].symbol}</span>
              {counts[m]}
            </span>
          ))}
        </span>
      </div>
    )
  }

  return (
    <div className="analysis-summary">
      <div className="accuracy-duel" aria-label="Genauigkeit">
        {face('white')}
        {face('black')}
      </div>
      {kind && move && (
        <p className={`analysis-verdict move-${kind}`}>
          <span className="verdict-move">
            {formatSan(move.san, settings.notation)}
            <span className="move-mark">{MISTAKE_INFO[kind].symbol}</span>
          </span>
          <span>
            {MISTAKE_INFO[kind].label}, besser war{' '}
            <strong>{formatSan(move.bestMove.san, settings.notation)}</strong>
          </span>
        </p>
      )}
      {explanation && (
        <p className="analysis-explain">
          <span>{explanation}</span>
          <SpeakButton text={explanation} />
        </p>
      )}
    </div>
  )
}
