import { speak, speechAvailable } from './speech.ts'

/** Small speaker button that reads `text` aloud. */
export function SpeakButton({ text }: { text: string }) {
  if (!speechAvailable()) return null
  return (
    <button
      type="button"
      className="speak-button"
      title="Vorlesen"
      aria-label="Vorlesen"
      onClick={() => speak(text)}
    >
      🔊
    </button>
  )
}
