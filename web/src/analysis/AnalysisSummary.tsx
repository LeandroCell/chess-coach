import { useEffect, useMemo } from 'react'
import type { Color, GameAnalysis, GameDetail } from '../api/schema.gen.ts'
import { pick } from '../coach/coach.ts'
import { COMMENTARY } from '../explain/commentary.ts'
import { explainAnalysedMove, lessonForAnalysedMove } from '../explain/fromAnalysis.ts'
import { modelLabel, useLlmExplanation } from '../explain/llmExplanation.ts'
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
/** Longest wait for the language model before the own text is read instead. */
const LLM_WAIT_MS = 4000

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
  // Own text from the engine lines; the language model's text replaces it once it is there.
  const { template, prefix } = useMemo(() => {
    const own = myColor !== undefined && analysis.moves[ply - 1]?.color === myColor
    const text = explainAnalysedMove(analysis, ply, {
      format: (san) => formatSan(san, notation),
      own,
    })
    const mistake = mistakeAt(analysis, ply)
    // A commentator's line on your own mistakes; fixed per move so it does not change on re-render.
    const line = text && own && mistake ? pick(COMMENTARY[mistake], () => (ply * 0.618) % 1) : null
    return { template: text, prefix: line }
  }, [analysis, ply, notation, myColor])
  // The language model only explains mistakes; good moves keep the own text.
  const llm = useLlmExplanation(game.id, ply, !!template && !!mistakeAt(analysis, ply))
  const body = llm.kind === 'ok' ? llm.text : template
  const explanation = body ? (prefix ? `${prefix} ${body}` : body) : null
  const waiting = llm.kind === 'loading'
  const lesson = useMemo(() => lessonForAnalysedMove(analysis, ply), [analysis, ply])
  // Everything the panel shows about this move, in reading order.
  const verdict =
    kind && move
      ? `${formatSan(move.san, notation)} ${QUALITY_INFO[kind].verdict}${
          BAD.has(kind) ? `, besser war ${formatSan(move.bestMove.san, notation)}` : ''
        }.`
      : null
  // The rule of thumb is only shown, not read aloud.
  const spoken = [verdict, explanation].filter(Boolean).join(' ') || null
  /** Every move with a text is read aloud once you stay on it (SPEAK_DELAY_MS). */
  const autoSpeak = !!explanation

  // Read the explanation aloud once you stay on a mistake for a moment. Synthesis is
  // heavy, so skipping quickly through the game must not start it on every move.
  // While the language model is still writing, wait for it (at most LLM_WAIT_MS).
  useEffect(() => {
    if (!settings.speech) return
    prepareVoice()
    stopSpeaking()
    if (!spoken || !autoSpeak) return
    const timer = setTimeout(() => speak(spoken), waiting ? LLM_WAIT_MS : SPEAK_DELAY_MS)
    return () => clearTimeout(timer)
  }, [settings.speech, spoken, autoSpeak, waiting])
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
      {explanation && (llm.kind === 'ok' || waiting) && (
        <p className="analysis-source" aria-live="polite">
          {llm.kind === 'ok' ? modelLabel(llm) : 'KI-Erklärung wird geschrieben …'}
        </p>
      )}
      {explanation && lesson && (
        <p className="analysis-rule">
          <span aria-hidden>💡</span> <strong>{lesson.title}.</strong> {lesson.rule}
        </p>
      )}
      <h3 className="quality-title">Zugbewertung</h3>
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
      {settings.speech && <VoiceStatus />}
    </div>
  )
}
