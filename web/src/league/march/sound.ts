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

const SOUNDS = {
  /** Rises with the run of clean puzzles. */
  solved: (run: number) => {
    const note = 392 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16][Math.min(run, 8) - 1] / 12 || 0)
    tone(note, note, 0.16, 0.12)
    tone(note * 1.5, note * 1.5, 0.22, 0.1, 0.09)
  },
  wrong: () => tone(170, 70, 0.28, 0.16),
  station: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.3, 0.12, i * 0.11)),
}

export function play(sound: keyof typeof SOUNDS, run = 1): void {
  if (!soundOn()) return
  context ??= new AudioContext()
  void context.resume()
  SOUNDS[sound](run)
}
