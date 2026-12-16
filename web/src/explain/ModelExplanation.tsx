import { useEffect, useState } from 'react'
import { useSettings } from '../settings/useSettings.ts'
import { modelLabel, useLlmExplanation } from './llmExplanation.ts'
import { SpeakButton } from './SpeakButton.tsx'
import { speak } from './speech.ts'

/**
 * "Ausführlicher erklären": asks the backend's language model about one move, only
 * on click. Render it with `key={ply}` so a new move starts unasked again.
 */
export function ModelExplanation({ gameId, ply }: { gameId: string; ply: number }) {
  const { settings } = useSettings()
  const [asked, setAsked] = useState(false)
  const llm = useLlmExplanation(gameId, ply, asked)
  const text = llm.kind === 'ok' ? llm.text : null

  useEffect(() => {
    if (text && settings.speech) speak(text)
  }, [text, settings.speech])

  if (!asked) {
    return (
      <button className="model-explain-button" onClick={() => setAsked(true)}>
        🤖 Ausführlicher erklären
      </button>
    )
  }
  if (llm.kind === 'ok') {
    return (
      <>
        <p className="analysis-explain">
          <span>{llm.text}</span>
          <SpeakButton text={llm.text} />
        </p>
        <p className="analysis-source">{modelLabel(llm)}</p>
      </>
    )
  }
  return (
    <p className="analysis-source" aria-live="polite">
      {llm.kind === 'unavailable' ? llm.reason : 'KI-Erklärung wird geschrieben …'}
    </p>
  )
}
