import { useEffect, useMemo } from 'react'
import type { Color, GameAnalysis, GameDetail } from '../api/schema.gen.ts'
import { pick } from '../coach/coach.ts'
import { COMMENTARY } from '../explain/commentary.ts'
import { explainAnalysedMove, lessonForAnalysedMove } from '../explain/fromAnalysis.ts'
import { SpeakButton } from '../explain/SpeakButton.tsx'
import { prepareVoice, speak, stopSpeaking } from '../explain/speech.ts'
import { VoiceStatus } from '../explain/VoiceStatus.tsx'
import { formatSan } from '../settings/settings.ts'
import { useSettings } from '../settings/useSettings.ts'
import { formatAccuracy, mistakeAt } from './classification.ts'
import { BAD, QUALITIES, QUALITY_INFO, qualityAt, qualityCounts } from './moveQuality.ts'
import { QualityBadge } from './QualityBadge.tsx'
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
  const kind = qualityAt(analysis, ply)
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
    // A commentator's line on your own mistakes; fixed per move so it does not change on re-render.
    return `${pick(COMMENTARY[mistake], () => (ply * 0.618) % 1)} ${text}`
  }, [analysis, ply, notation, myColor])
  const lesson = useMemo(() => lessonForAnalysedMove(analysis, ply), [analysis, ply])
  // Everything the panel shows about this move, in reading order.
  const verdict =
    kind && move
      ? `${formatSan(move.san, notation)} ${QUALITY_INFO[kind].verdict}${
          BAD.has(kind) ? `, besser war ${formatSan(move.bestMove.san, notation)}` : ''
        }.`
      : null
  const spoken =
    [verdict, explanation, lesson && explanation ? `Merksatz: ${lesson.rule}` : null]
      .filter(Boolean)
      .join(' ') || null
  /** Read aloud by itself only when there is something to learn, not on every book move. */
  const autoSpeak = !!explanation || kind === 'brilliant' || kind === 'great'

  // Read the explanation aloud once you stay on a mistake for a moment. Synthesis is
  // heavy, so skipping quickly through the game must not start it on every move.
  useEffect(() => {
    if (!settings.speech) return
    prepareVoice()
    stopSpeaking()
    if (!spoken || !autoSpeak) return
    const timer = setTimeout(() => speak(spoken), SPEAK_DELAY_MS)
    return () => clearTimeout(timer)
  }, [settings.speech, spoken, autoSpeak])
  useEffect(() => stopSpeaking, [])

  const counts = useMemo(
    () => ({ white: qualityCounts(analysis, 'white'), black: qualityCounts(analysis, 'black') }),
    [analysis],
  )
  const face = (color: Color) => {
    return (
      <div className={`accuracy-face face-${color}${color === myColor ? ' face-mine' : ''}`}>
        <span className="accuracy-name">{color === myColor ? 'Du' : game[color].username}</span>
        <span className="accuracy-value" title="Genauigkeit">
          {formatAccuracy(analysis.accuracy[color])}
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
        <p className={`analysis-verdict q-${kind}`}>
          <QualityBadge quality={kind} large />
          <span>
            <strong className="verdict-move">{formatSan(move.san, settings.notation)}</strong>{' '}
            <strong className="verdict-label">{QUALITY_INFO[kind].verdict}</strong>
            {BAD.has(kind) || kind === 'good' || kind === 'excellent' ? (
              <>
                , {BAD.has(kind) ? 'besser war' : 'bester Zug war'}{' '}
                <strong>{formatSan(move.bestMove.san, settings.notation)}</strong>
              </>
            ) : (
              <span className="muted"> · {QUALITY_INFO[kind].hint}</span>
            )}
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
      <details className="quality-details">
        <summary>
          <span>Zugbewertung</span>
          <span className="quality-chips">
            {QUALITIES.filter((q) => BAD.has(q) || q === 'brilliant' || q === 'great')
              .filter((q) => counts.white[q] + counts.black[q] > 0)
              .map((q) => (
                <span key={q} className={`quality-chip q-${q}`} title={QUALITY_INFO[q].label}>
                  <QualityBadge quality={q} />
                  {myColor ? counts[myColor][q] : counts.white[q] + counts.black[q]}
                </span>
              ))}
          </span>
        </summary>
        <table className="quality-table" aria-label="Zugbewertung">
          <tbody>
            {QUALITIES.filter((q) => counts.white[q] + counts.black[q] > 0).map((q) => (
              <tr key={q}>
                <th scope="row" title={QUALITY_INFO[q].hint}>
                  {QUALITY_INFO[q].label}
                </th>
                <td className={`q-count q-${q}`}>{counts.white[q]}</td>
                <td>
                  <QualityBadge quality={q} />
                </td>
                <td className={`q-count q-${q}`}>{counts.black[q]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      {settings.speech && <VoiceStatus />}
    </div>
  )
}
