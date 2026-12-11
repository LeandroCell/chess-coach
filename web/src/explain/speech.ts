/**
 * Reads coach texts aloud. Natural voice: Piper, locally in the browser
 * (`piperVoice.ts`); if that fails, the browser's own robotic voice. Chess notation
 * is turned into words first: "Nxe5+" -> "Springer schlägt e5, Schach".
 */

import { DEFAULT_VOICE, type VoiceId, voiceById } from './voices.ts'

const PIECES: Record<string, string> = {
  K: 'König',
  Q: 'Dame',
  D: 'Dame',
  R: 'Turm',
  T: 'Turm',
  B: 'Läufer',
  L: 'Läufer',
  N: 'Springer',
  S: 'Springer',
  '♔': 'König',
  '♕': 'Dame',
  '♖': 'Turm',
  '♗': 'Läufer',
  '♘': 'Springer',
}

const MOVE =
  /(?<![\p{L}\d])(O-O-O|O-O|([KQRBNDTLS♔♕♖♗♘])?([a-h])?([1-8])?(x)?([a-h][1-8])(?:=([QRBNDTLS♕♖♗♘]))?)([+#])?(?![\p{L}\d])/gu

/** One SAN move in spoken German. */
function spokenMove(
  castle: string,
  piece: string | undefined,
  file: string | undefined,
  rank: string | undefined,
  capture: string | undefined,
  to: string,
  promotion: string | undefined,
  suffix: string | undefined,
): string {
  let words: string
  if (castle === 'O-O-O') words = 'lange Rochade'
  else if (castle === 'O-O') words = 'kurze Rochade'
  else {
    const who = piece ? PIECES[piece] : capture ? `${file ?? ''}` : ''
    const from = piece ? `${file ?? ''}${rank ?? ''}` : ''
    words = [who, from, capture ? 'schlägt' : '', to].filter(Boolean).join(' ')
    if (promotion) words += `, wird ${PIECES[promotion]}`
  }
  if (suffix === '#') words += ', Checkmate'
  else if (suffix === '+') words += ', Schach'
  return words
}

/** Text with SAN moves, move numbers and signed evaluations turned into spoken German. */
/** English chess words spelled so the German voice says them roughly right. */
const ENGLISH_SOUNDS: Record<string, string> = {
  Checkmate: 'Tschekmeit',
  Mate: 'Meit',
  Blunder: 'Blander',
  Theory: 'Thiori',
  Brilliant: 'Brilljent',
  'Best Move': 'Best Muuv',
  'Great Move': 'Greit Muuv',
}
const ENGLISH = new RegExp(`\\b(${Object.keys(ENGLISH_SOUNDS).join('|')})\\b`, 'g')

export function toSpeech(text: string): string {
  return text
    .replace(/\b\d+(\.|…)(?=[\p{L}♔♕♖♗♘])/gu, '')
    .replace(MOVE, (_, castle, piece, file, rank, capture, to, promotion, suffix) =>
      spokenMove(castle, piece, file, rank, capture, to ?? '', promotion, suffix),
    )
    .replace(/(^|\s)\+(\d)/g, '$1plus $2')
    .replace(/(^|\s)−(\d)/g, '$1minus $2')
    .replace(/[🎉💡]/gu, '')
    .replace(ENGLISH, (word) => ENGLISH_SOUNDS[word])
}

/** Splits text into sentences, so the first one can play while the next is computed. */
export function sentences(text: string): string[] {
  return (text.match(/[^.!?]+[.!?]*/g) ?? []).map((s) => s.trim()).filter(Boolean)
}

// --- Voice status, for showing the one-time download -------------------------

export type VoiceStatus =
  | { kind: 'idle' }
  | { kind: 'loading'; share: number }
  | { kind: 'ready' }
  /** Piper failed; the browser's own voice is used instead. */
  | { kind: 'fallback'; reason: string }

let status: VoiceStatus = { kind: 'idle' }
const listeners = new Set<() => void>()
function setStatus(next: VoiceStatus) {
  status = next
  listeners.forEach((l) => l())
}
export const voiceStatus = () => status
export function subscribeVoice(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

// --- Playback ----------------------------------------------------------------

export const speechAvailable = () =>
  typeof window !== 'undefined' && (typeof Audio !== 'undefined' || 'speechSynthesis' in window)

/** Bumped by stopSpeaking(): everything queued before it is dropped. */
let generation = 0
let synthChain: Promise<unknown> = Promise.resolve()
let playChain: Promise<unknown> = Promise.resolve()
let current: HTMLAudioElement | null = null

const onProgress = (share: number) => {
  if (status.kind !== 'ready') setStatus({ kind: 'loading', share })
}

/** Piper voice in use (setting `coachVoice`). */
let voice: VoiceId = DEFAULT_VOICE
export function setSpeechVoice(id: VoiceId) {
  if (id === voice) return
  voice = id
  stopSpeaking()
  // The new voice loads on next use; a failed one gets another chance.
  setStatus({ kind: 'idle' })
}

/** 0 = silent, 1 = normalised to full scale, up to 3 = compressed louder. */
let volume = 1.5
export function setSpeechVolume(value: number) {
  volume = Math.max(0, Math.min(3, value))
}

/** Gain that lifts a quiet recording to full scale, times the chosen volume. */
export function gainFor(peak: number, chosen: number): number {
  if (chosen <= 0) return 0
  return (chosen / Math.max(peak, 0.05)) * 0.95
}

let audioContext: AudioContext | null = null
let currentSource: AudioBufferSourceNode | null = null

/**
 * Browsers only let an AudioContext run after a click or key press. Create and
 * resume it on the first interaction; until then (or if it stays suspended) the
 * plain <audio> element plays instead, so nothing waits forever.
 */
function unlockAudio() {
  if (typeof AudioContext === 'undefined') return
  audioContext ??= new AudioContext()
  if (audioContext.state === 'suspended') void audioContext.resume()
}
if (typeof window !== 'undefined') {
  for (const type of ['pointerdown', 'keydown'] as const)
    window.addEventListener(type, unlockAudio, { capture: true, passive: true })
}

/** Resolves after `ms` at the latest, so a stuck promise cannot block the queue. */
const within = <T>(promise: Promise<T>, ms: number) =>
  Promise.race([promise, new Promise<void>((resolve) => setTimeout(resolve, ms))])

/**
 * Web Audio path: an <audio> element stops at volume 1, and Piper's output is
 * quiet. Normalise to the peak, apply the volume, and let a compressor catch
 * anything above full scale so it gets louder instead of clipping.
 */
async function playLoud(blob: Blob, gen: number): Promise<void> {
  audioContext ??= new AudioContext()
  const ctx = audioContext
  if (ctx.state !== 'running') await within(ctx.resume(), 300)
  if (ctx.state !== 'running') throw new Error('audio context not allowed yet')
  const buffer = await ctx.decodeAudioData(await blob.arrayBuffer())
  if (gen !== generation) return
  let peak = 0
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    for (const v of buffer.getChannelData(c)) peak = Math.max(peak, Math.abs(v))
  }
  const source = ctx.createBufferSource()
  source.buffer = buffer
  const gain = ctx.createGain()
  gain.gain.value = gainFor(peak, volume)
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -6
  limiter.knee.value = 6
  limiter.ratio.value = 12
  limiter.attack.value = 0.003
  limiter.release.value = 0.1
  source.connect(gain).connect(limiter).connect(ctx.destination)
  currentSource = source
  const ended = new Promise<void>((resolve) => {
    source.onended = () => resolve()
    source.start()
  })
  // onended can go missing (e.g. a suspended context); never wait much past the end.
  await within(ended, buffer.duration * 1000 + 1500)
  if (currentSource === source) currentSource = null
}

async function play(blob: Blob, gen: number): Promise<void> {
  if (gen !== generation) return
  if (typeof AudioContext !== 'undefined') {
    try {
      return await playLoud(blob, gen)
    } catch {
      // fall through to the plain element
    }
  }
  return playElement(blob, gen)
}

function playElement(blob: Blob, gen: number): Promise<void> {
  if (gen !== generation) return Promise.resolve()
  const playing = new Promise<void>((resolve) => {
    const url = URL.createObjectURL(blob)
    const audio = new Audio(url)
    audio.volume = Math.min(1, volume)
    current = audio
    const done = () => {
      URL.revokeObjectURL(url)
      if (current === audio) current = null
      resolve()
    }
    audio.onended = done
    audio.onerror = done
    audio.onpause = done
    audio.play().catch(done)
  })
  return within(playing, 60_000)
}

/**
 * Speaks `text` with the natural Piper voice; by default cuts off whatever was
 * being said, else queues it. Falls back to the browser voice if Piper fails.
 */
export function speak(text: string, { interrupt = true } = {}) {
  if (!speechAvailable()) return
  if (interrupt) stopSpeaking()
  const spoken = toSpeech(text)
  if (status.kind === 'fallback') return systemSpeak(spoken)
  const gen = generation
  const parts = sentences(spoken)
  parts.forEach((sentence, index) => {
    // Compute one after the other (one model), play in order as soon as ready.
    const audio = synthChain.then(async () => {
      if (gen !== generation) return null
      const { synthesize } = await import('./piperClient.ts')
      const blob = await synthesize(sentence, voiceById(voice).piper, onProgress)
      if (status.kind !== 'ready') setStatus({ kind: 'ready' })
      return blob
    })
    synthChain = audio.catch(() => null)
    playChain = playChain.then(async () => {
      try {
        const blob = await audio
        if (import.meta.env.DEV)
          console.debug('[speech]', gen === generation ? 'play' : 'skip', sentence)
        if (blob) await play(blob, gen)
      } catch (e) {
        if (status.kind === 'fallback' || gen !== generation) return
        setStatus({ kind: 'fallback', reason: (e as Error).message })
        // Only one voice at a time: drop the Piper sentences still queued and let
        // the browser voice say the rest, from the sentence that failed.
        generation++
        systemSpeak(parts.slice(index).join(' '))
      }
    })
  })
}

export function stopSpeaking() {
  generation++
  current?.pause()
  try {
    currentSource?.stop()
  } catch {
    // already stopped
  }
  currentSource = null
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel()
}

/** Starts the voice download ahead of time (e.g. when a coach game starts). */
export function prepareVoice() {
  if (status.kind !== 'idle') return
  setStatus({ kind: 'loading', share: 0 })
  import('./piperClient.ts')
    .then(({ loadVoice }) => loadVoice(voiceById(voice).piper, onProgress))
    .then(() => setStatus({ kind: 'ready' }))
    .catch((e: unknown) => setStatus({ kind: 'fallback', reason: (e as Error).message }))
}

/** The browser's built-in voice (robotic, but always there). */
function systemSpeak(spoken: string) {
  if (!('speechSynthesis' in window)) return
  const utterance = new SpeechSynthesisUtterance(spoken)
  utterance.lang = 'de-DE'
  utterance.volume = Math.min(1, volume)
  const voices = window.speechSynthesis.getVoices()
  const voice =
    voices.find((v) => v.lang === 'de-DE') ?? voices.find((v) => v.lang.startsWith('de'))
  if (voice) utterance.voice = voice
  window.speechSynthesis.speak(utterance)
}
