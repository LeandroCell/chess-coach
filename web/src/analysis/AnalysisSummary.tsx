import { useEffect, useMemo } from 'react'
import type { Color, GameAnalysis, GameDetail } from '../api/schema.gen.ts'
import { pick, ROASTS } from '../coach/coach.ts'
import { explainAnalysedMove, lessonForAnalysedMove } from '../explain/fromAnalysis.ts'
import { SpeakButton } from '../explain/SpeakButton.tsx'
import { prepareVoice, speak, stopSpeaking } from '../explain/speech.ts'
import { VoiceStatus } from '../explain/VoiceStatus.tsx'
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

/** How long a mistake must stay on screen before it is read aloud. */
const SPEAK_DELAY_MS = 700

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
  const explanation = useMemo(() => {
    const own = myColor !== undefined && analysis.moves[ply - 1]?.color === myColor
    const text = explainAnalysedMove(analysis, ply, {
      format: (san) => formatSan(san, notation),
      own,
    })
    const mistake = mistakeAt(analysis, ply)
    if (!text || !own || !mistake) return text
    // A cheeky line for your own mistakes; fixed per move so it does not change on re-render.
    return `${pick(ROASTS[mistake], () => (ply * 0.618) % 1)} ${text}`
  }, [analysis, ply, notation, myColor])
  const lesson = useMemo(() => lessonForAnalysedMove(analysis, ply), [analysis, ply])
  const spoken = explanation && lesson ? `${explanation} Merksatz: ${lesson.rule}` : explanation

  // Read the explanation aloud once you stay on a mistake for a moment. Synthesis is
  // heavy, so skipping quickly through the game must not start it on every move.
  useEffect(() => {
    if (!settings.speech) return
    prepareVoice()
    stopSpeaking()
    if (!spoken) return
    const timer = setTimeout(() => speak(spoken), SPEAK_DELAY_MS)
    return () => clearTimeout(timer)
  }, [settings.speech, spoken])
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
          <SpeakButton text={spoken ?? explanation} />
        </p>
      )}
      {explanation && lesson && (
        <p className="analysis-rule">
          <span aria-hidden>💡</span> <strong>{lesson.title}.</strong> {lesson.rule}
        </p>
      )}
      {settings.speech && <VoiceStatus />}
    </div>
  )
}
