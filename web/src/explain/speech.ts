/**
 * Reads coach texts aloud with the browser's own speech synthesis (Web Speech API,
 * no cloud service). Chess notation is turned into words first: "Nxe5+" ->
 * "Springer schlägt e5, Schach".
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

export const speechAvailable = () => typeof window !== 'undefined' && 'speechSynthesis' in window

function germanVoice(): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices()
  return voices.find((v) => v.lang === 'de-DE') ?? voices.find((v) => v.lang.startsWith('de'))
}

/** Speaks `text`; by default cuts off whatever was being said, else queues it. */
export function speak(text: string, { interrupt = true } = {}) {
  if (!speechAvailable()) return
  const synth = window.speechSynthesis
  if (interrupt) synth.cancel()
  const utterance = new SpeechSynthesisUtterance(toSpeech(text))
  utterance.lang = 'de-DE'
  const voice = germanVoice()
  if (voice) utterance.voice = voice
  utterance.rate = 1.05
  synth.speak(utterance)
}

export function stopSpeaking() {
  if (speechAvailable()) window.speechSynthesis.cancel()
}
