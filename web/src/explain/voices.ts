/**
 * German Piper voices to choose from (rhasspy/piper-voices on Hugging Face). Each is
 * downloaded once when first used and then kept in the browser (OPFS).
 * Licenses from each MODEL_CARD: Thorsten and Kerstin CC0; Karlsson, Eva K and
 * Ramona from the M-AILABS dataset ("see URL", to check before publishing).
 * Pavoque is left out: CC BY-NC-SA.
 */
export const VOICES = [
  { id: 'thorsten', piper: 'de_DE-thorsten-medium', name: 'Thorsten', gender: 'm' },
  { id: 'karlsson', piper: 'de_DE-karlsson-low', name: 'Karlsson', gender: 'm' },
  { id: 'kerstin', piper: 'de_DE-kerstin-low', name: 'Kerstin', gender: 'f' },
  { id: 'eva', piper: 'de_DE-eva_k-x_low', name: 'Eva', gender: 'f' },
  { id: 'ramona', piper: 'de_DE-ramona-low', name: 'Ramona', gender: 'f' },
] as const

export type VoiceId = (typeof VOICES)[number]['id']
export type PiperVoiceId = (typeof VOICES)[number]['piper']

export const DEFAULT_VOICE: VoiceId = 'thorsten'

export const voiceById = (id: VoiceId) => VOICES.find((v) => v.id === id) ?? VOICES[0]
