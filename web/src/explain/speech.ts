/**
 * Reads coach texts aloud. Natural voice: Piper, locally in the browser
 * (`piperVoice.ts`); if that fails, the browser's own robotic voice. Chess notation
 * is turned into words first: "Nxe5+" -> "Springer schlägt e5, Schach".
 */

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
  if (suffix === '#') words += ', Matt'
  else if (suffix === '+') words += ', Schach'
  return words
}

/** Text with SAN moves, move numbers and signed evaluations turned into spoken German. */
export function toSpeech(text: string): string {
  return text
    .replace(/\b\d+(\.|…)(?=[\p{L}♔♕♖♗♘])/gu, '')
    .replace(MOVE, (_, castle, piece, file, rank, capture, to, promotion, suffix) =>
      spokenMove(castle, piece, file, rank, capture, to ?? '', promotion, suffix),
    )
    .replace(/(^|\s)\+(\d)/g, '$1plus $2')
    .replace(/(^|\s)−(\d)/g, '$1minus $2')
    .replace(/[🎉💡]/gu, '')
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
 * Web Audio path: an <audio> element stops at volume 1, and Piper's output is
 * quiet. Normalise to the peak, apply the volume, and let a compressor catch
 * anything above full scale so it gets louder instead of clipping.
 */
async function playLoud(blob: Blob, gen: number): Promise<void> {
  audioContext ??= new AudioContext()
  const ctx = audioContext
  if (ctx.state === 'suspended') await ctx.resume()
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
  await new Promise<void>((resolve) => {
    source.onended = () => {
      if (currentSource === source) currentSource = null
      resolve()
    }
    source.start()
  })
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
  return new Promise((resolve) => {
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
  for (const sentence of sentences(spoken)) {
    // Compute one after the other (one model), play in order as soon as ready.
    const audio = synthChain.then(async () => {
      if (gen !== generation) return null
      const { synthesize } = await import('./piperClient.ts')
      const blob = await synthesize(sentence, onProgress)
      if (status.kind !== 'ready') setStatus({ kind: 'ready' })
      return blob
    })
    synthChain = audio.catch(() => null)
    playChain = playChain.then(async () => {
      try {
        const blob = await audio
        if (blob) await play(blob, gen)
      } catch (e) {
        if (status.kind === 'fallback' || gen !== generation) return
        setStatus({ kind: 'fallback', reason: (e as Error).message })
        systemSpeak(spoken)
      }
    })
  }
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
    .then(({ loadVoice }) => loadVoice(onProgress))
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
