import { useSyncExternalStore } from 'react'
import { subscribeVoice, voiceStatus } from './speech.ts'

/** Hint while the natural voice is downloaded the first time. */
export function VoiceStatus() {
  const status = useSyncExternalStore(subscribeVoice, voiceStatus)
  if (status.kind === 'loading') {
    return (
      <p className="voice-status">
        Stimme wird geladen (nur beim ersten Mal) … {Math.round(status.share * 100)} %
      </p>
    )
  }
  if (status.kind === 'fallback') {
    return (
      <p className="voice-status" title={status.reason}>
        Natürliche Stimme nicht verfügbar, ich nehme die Browser-Stimme.
      </p>
    )
  }
  return null
}
