/** Short sounds for the league, made with Web Audio (no files). Off with the sound button. */
const KEY = 'chess-coach.league.sound'
let context: AudioContext | null = null

export function soundOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off'
  } catch {
    return true
  }
}

export function setSoundOn(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off')
  } catch {
    // storage blocked: the choice lasts until the page is closed
  }
}

function tone(from: number, to: number, seconds: number, volume: number, delay = 0) {
  if (!context) return
  const start = context.currentTime + delay
  const oscillator = context.createOscillator()
  const gain = context.createGain()
  oscillator.type = 'triangle'
  oscillator.frequency.setValueAtTime(from, start)
  oscillator.frequency.exponentialRampToValueAtTime(to, start + seconds)
  gain.gain.setValueAtTime(volume, start)
  gain.gain.exponentialRampToValueAtTime(0.001, start + seconds)
  oscillator.connect(gain).connect(context.destination)
  oscillator.start(start)
  oscillator.stop(start + seconds)
}

/** A short thud of noise, like wood on wood. */
function thud(volume: number, seconds: number) {
  if (!context) return
  const length = Math.floor(context.sampleRate * seconds)
  const buffer = context.createBuffer(1, length, context.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3
  const source = context.createBufferSource()
  source.buffer = buffer
  const filter = context.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = 1400
  const gain = context.createGain()
  gain.gain.value = volume
  source.connect(filter).connect(gain).connect(context.destination)
  source.start()
}

const melody = (notes: number[], step = 0.11) =>
  notes.forEach((f, i) => tone(f, f, step * 2.6, 0.12, i * step))

const SOUNDS = {
  /** A piece is captured. */
  capture: () => {
    thud(0.3, 0.16)
    tone(150, 50, 0.18, 0.2)
  },
  mate: () => {
    thud(0.45, 0.4)
    tone(110, 35, 0.5, 0.28)
  },
  boss: () => [98, 92, 82].forEach((f, i) => tone(f, f, 0.5, 0.2, i * 0.22)),
  tick: () => tone(440, 440, 0.1, 0.12),
  go: () => tone(880, 880, 0.35, 0.12),
  /** The bot in a duel solved one. */
  rival: () => tone(260, 220, 0.12, 0.07),
  lost: () => melody([392, 330, 262, 196], 0.16),
  ascend: () => melody([262, 330, 392, 523, 659, 784, 1047, 1319], 0.09),
  /** Rises with the run of clean puzzles. */
  solved: (run: number) => {
    const note = 392 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16][Math.min(run, 8) - 1] / 12 || 0)
    tone(note, note, 0.16, 0.12)
    tone(note * 1.5, note * 1.5, 0.22, 0.1, 0.09)
  },
  wrong: () => tone(170, 70, 0.28, 0.16),
  station: () => melody([523, 659, 784, 1047]),
}

export function play(sound: keyof typeof SOUNDS, run = 1): void {
  if (!soundOn()) return
  context ??= new AudioContext()
  void context.resume()
  SOUNDS[sound](run)
}
