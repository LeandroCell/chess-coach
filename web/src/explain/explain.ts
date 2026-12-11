/**
 * Explains in words why the engine's move is better than the one played.
 *
 * Only facts go in: Stockfish's lines and evaluations from the backend. The lines
 * are played through with chess.js (rules only) to read off what happens on the
 * board: material won or lost, mate, check, castling, development. Nothing here
 * evaluates a position itself. An LLM may later reword these facts (Phase 5).
 */
import { Chess, type Move, type PieceSymbol } from 'chess.js'
import type { Eval } from '../api/schema.gen.ts'
import { PIECE_VALUES, type Side } from '../board/game.ts'

export interface ExplainInput {
  /** Position before the move. */
  fenBefore: string
  mover: Side
  /** Move that was played, SAN. */
  played: string
  /** Engine line after the played move (the opponent's best reply first), SAN. */
  playedLine: readonly string[]
  /** Engine's best move in the position before, SAN. */
  best: string
  /** Engine line after the best move (opponent's reply first), SAN. */
  bestLine: readonly string[]
  /** Evaluations after the played and after the best move, White's view. */
  evalPlayed: Eval
  evalBest: Eval
  /** Writes a SAN move for display (notation setting); default as is. */
  format?: (san: string) => string
  /** The user made the move ("du") or someone else (side name). Default: the user. */
  own?: boolean
}

/** How far a line is followed when counting material. */
const LOOKAHEAD = 6

const PIECE_WORDS: Record<PieceSymbol, string> = {
  p: 'einen Bauern',
  n: 'einen Springer',
  b: 'einen Läufer',
  r: 'einen Turm',
  q: 'die Dame',
  k: 'den König',
}

const sideWord = (side: Side) => (side === 'white' ? 'Weiß' : 'Schwarz')
const other = (side: Side): Side => (side === 'white' ? 'black' : 'white')
const color = (side: Side) => (side === 'white' ? 'w' : 'b')

/** Material of one side minus the other's, in pawns. */
function balance(chess: Chess, side: Side): number {
  let sum = 0
  for (const row of chess.board())
    for (const sq of row) if (sq) sum += (sq.color === color(side) ? 1 : -1) * PIECE_VALUES[sq.type]
  return sum
}

interface Played {
  moves: Move[]
  /** Material change for the mover after the whole (shortened) line. */
  materialDelta: number
  /** The line ends in mate. */
  mate: boolean
}

/** Plays `first` and then up to LOOKAHEAD plies of `line`; stops at an illegal move. */
function playLine(fen: string, first: string, line: readonly string[], mover: Side): Played | null {
  const chess = new Chess(fen)
  const start = balance(chess, mover)
  const moves: Move[] = []
  try {
    moves.push(chess.move(first))
  } catch {
    return null
  }
  // Follow the line; past LOOKAHEAD only while captures go on, so an exchange is complete.
  for (let i = 0; i < line.length && i < LOOKAHEAD + 4; i++) {
    if (i >= LOOKAHEAD && !moves.at(-1)?.captured) break
    try {
      moves.push(chess.move(line[i]))
    } catch {
      break
    }
    if (chess.isCheckmate()) break
  }
  return { moves, materialDelta: balance(chess, mover) - start, mate: chess.isCheckmate() }
}

/** "einen Läufer", "zwei Bauern", "etwa 4 Bauerneinheiten". */
export function materialWords(pawns: number): string {
  const n = Math.round(pawns)
  if (n === 1) return 'einen Bauern'
  if (n === 2) return 'zwei Bauern'
  if (n === 3) return 'eine Figur'
  if (n === 5) return 'einen Turm'
  if (n === 9) return 'die Dame'
  return `etwa ${n} Bauerneinheiten`
}

/** Moves with numbers as in a book: "3…Nxe4 4.Qe2". */
function lineText(
  moves: readonly Move[],
  fen: string,
  count = 4,
  format: (san: string) => string = (s) => s,
): string {
  const [, turn, , , , fullmove] = fen.split(' ')
  let number = Number(fullmove)
  let white = turn === 'w'
  const parts: string[] = []
  moves.slice(0, count).forEach((m, i) => {
    if (white) parts.push(`${number}.${format(m.san)}`)
    else parts.push(i === 0 ? `${number}…${format(m.san)}` : format(m.san))
    if (!white) number++
    white = !white
  })
  return parts.join(' ')
}

/** Evaluation from one side's view: "+1,2", "−0,4", "Matt in 3". */
export function evalWords(value: Eval, side: Side, own = true): string {
  const sign = side === 'white' ? 1 : -1
  if (value.mate != null) {
    const m = value.mate * sign
    if (m === 0) return 'Checkmate'
    const who = own ? 'dich' : sideWord(side)
    return m > 0 ? `Mate in ${m} für ${who}` : `Mate in ${-m} gegen ${who}`
  }
  const pawns = ((value.cp ?? 0) * sign) / 100
  const text = Math.abs(pawns).toFixed(1).replace('.', ',')
  return `${pawns >= 0 ? '+' : '−'}${text}`
}

/** Mate in n for `side`, from a White's-view evaluation; null if none. */
function mateFor(value: Eval, side: Side): number | null {
  if (value.mate == null || value.mate === 0) return null
  const m = side === 'white' ? value.mate : -value.mate
  return m > 0 ? m : null
}

/** Words that change with the point of view: "du verlierst" or "Schwarz verliert". */
function voice(input: ExplainInput) {
  const own = input.own ?? true
  const name = sideWord(input.mover)
  return {
    own,
    /** "aus deiner Sicht" / "aus Sicht von Schwarz" */
    view: own ? 'aus deiner Sicht' : `aus Sicht von ${name}`,
    loses: own ? 'verlierst du' : `verliert ${name}`,
    wins: own ? 'gewinnst du' : `gewinnt ${name}`,
    forces: own ? 'erzwingst du' : `erzwingt ${name}`,
    position: own ? 'deine Stellung' : `die Stellung von ${name}`,
  }
}

const formatter = (input: ExplainInput) => input.format ?? ((san: string) => san)

/** What the refutation of the played move does. */
function whyBad(input: ExplainInput, line: Played): string {
  const f = formatter(input)
  const v = voice(input)
  const played = f(input.played)
  const opp = sideWord(other(input.mover))
  const reply = line.moves.slice(1)
  const after = afterFirst(input)
  const mateIn = mateFor(input.evalPlayed, other(input.mover))
  if (mateIn != null && reply.length > 0) {
    const moves = mateIn === 1 ? 'einem Zug' : `${mateIn} Zügen`
    return `Nach ${played} kann ${opp} in ${moves} mattsetzen: ${lineText(reply, after, 2 * mateIn, f)}.`
  }
  if (reply.length === 0) return `${played} verschlechtert ${v.position}.`
  const first = reply[0]
  if (first.captured && first.to === line.moves[0].to) {
    const tail =
      line.materialDelta <= -1
        ? `, und am Ende ${v.loses} ${materialWords(-line.materialDelta)}`
        : ''
    return `Nach ${played} schlägt ${opp} mit ${f(first.san)} ${PIECE_WORDS[first.captured]}${tail}.`
  }
  if (line.materialDelta <= -1) {
    return `Nach ${played} folgt ${lineText(reply, after, 4, f)}, und dabei ${v.loses} ${materialWords(-line.materialDelta)}.`
  }
  return `Nach ${played} antwortet ${opp} am besten mit ${lineText(reply, after, 3, f)} und steht danach besser.`
}

/** What the engine's move achieves. */
function whyBest(input: ExplainInput, line: Played): string {
  const f = formatter(input)
  const v = voice(input)
  const best = f(input.best)
  const move = line.moves[0]
  const mateIn = mateFor(input.evalBest, input.mover)
  if (move.san.includes('#')) return `${best} hätte sofort mattgesetzt.`
  if (mateIn != null) {
    return `Mit ${best} ${v.forces} Mate in ${mateIn}: ${lineText(line.moves, input.fenBefore, 2 * mateIn - 1, f)}.`
  }
  if (line.materialDelta >= 1) {
    return `Mit ${best} ${v.wins} ${materialWords(line.materialDelta)}: ${lineText(line.moves, input.fenBefore, 4, f)}.`
  }
  if (move.captured) return `${best} schlägt ${PIECE_WORDS[move.captured]}, ohne etwas herzugeben.`
  if (move.san.startsWith('O-O')) return `${best} bringt den König in Sicherheit.`
  if (move.san.includes('+')) return `${best} gibt Schach und behält die Initiative.`
  const backRank = input.mover === 'white' ? '1' : '8'
  if ((move.piece === 'n' || move.piece === 'b') && move.from[1] === backRank) {
    return `${best} entwickelt eine Figur und hält die Stellung zusammen.`
  }
  return `Stockfishs Plan mit ${best}: ${lineText(line.moves, input.fenBefore, 3, f)}.`
}

/** Position after the played move, for numbering the reply line. */
function afterFirst(input: ExplainInput): string {
  const chess = new Chess(input.fenBefore)
  chess.move(input.played)
  return chess.fen()
}

/**
 * Two or three sentences: what goes wrong after the played move, what the best
 * move does, and both evaluations. Null if the lines cannot be played.
 */
export function explainMistake(input: ExplainInput): string | null {
  const playedLine = playLine(input.fenBefore, input.played, input.playedLine, input.mover)
  const bestLine = playLine(input.fenBefore, input.best, input.bestLine, input.mover)
  if (!playedLine || !bestLine) return null
  const f = formatter(input)
  const v = voice(input)
  const evals = `Stockfish ${v.view}: ${evalWords(input.evalBest, input.mover, v.own)} nach ${f(input.best)}, ${evalWords(input.evalPlayed, input.mover, v.own)} nach ${f(input.played)}.`
  return `${whyBad(input, playedLine)} ${whyBest(input, bestLine)} ${evals}`
}

// --- Lessons: the pattern behind a mistake, and how to remember it ----------

export type LessonId =
  | 'allowedMate'
  | 'missedMate'
  | 'hangingPiece'
  | 'lostMaterial'
  | 'missedWin'
  | 'kingSafety'
  | 'development'
  | 'plan'

export interface Lesson {
  id: LessonId
  title: string
  /** Rule of thumb to remember. */
  rule: string
}

/** Rules of thumb per pattern. Plain chess teaching, no engine claims. */
export const LESSONS: Record<LessonId, Lesson> = {
  allowedMate: {
    id: 'allowedMate',
    title: 'Matt zugelassen',
    rule: 'Nach jedem Zug des Gegners zuerst fragen: Welche Schachs hat er jetzt? Ein König ohne Fluchtfeld ist immer in Gefahr.',
  },
  missedMate: {
    id: 'missedMate',
    title: 'Matt verpasst',
    rule: 'Schachs, Schläge, Drohungen, in genau dieser Reihenfolge. Wer immer zuerst alle Schachs prüft, findet auch das Matt.',
  },
  hangingPiece: {
    id: 'hangingPiece',
    title: 'Figur eingestellt',
    rule: 'Blunder-Check vor jedem Zug: Wohin ziehe ich, wer greift das Feld an, wer deckt es? Mehr Angreifer als Verteidiger heißt: weg ist sie.',
  },
  lostMaterial: {
    id: 'lostMaterial',
    title: 'Material verloren',
    rule: 'Bevor du ziehst: Was will der Gegner nach meinem Zug? Geh seine Schlagzüge einmal im Kopf durch.',
  },
  missedWin: {
    id: 'missedWin',
    title: 'Gewinn verpasst',
    rule: 'Ungedeckte Figuren fallen ab. Schau bei jedem Zug, ob beim Gegner etwas ungeschützt herumsteht.',
  },
  kingSafety: {
    id: 'kingSafety',
    title: 'König nicht in Sicherheit',
    rule: 'Eröffnung in drei Schritten: Figuren entwickeln, rochieren, Türme verbinden. Der König hat in der Mitte nichts verloren.',
  },
  development: {
    id: 'development',
    title: 'Entwicklung verschlafen',
    rule: 'Erst alle Leichtfiguren raus, Springer vor Läufer, keine Figur zweimal ziehen, solange andere noch zu Hause stehen.',
  },
  plan: {
    id: 'plan',
    title: 'Besserer Plan',
    rule: 'Such immer zwei Kandidatenzüge und vergleiche sie, bevor du ziehst. Der erste Zug, der dir einfällt, ist selten der beste.',
  },
}

/** The pattern behind a mistake, read from the same engine facts as the explanation. */
export function lessonFor(input: ExplainInput): Lesson {
  const played = playLine(input.fenBefore, input.played, input.playedLine, input.mover)
  const best = playLine(input.fenBefore, input.best, input.bestLine, input.mover)
  if (mateFor(input.evalPlayed, other(input.mover)) != null) return LESSONS.allowedMate
  if (best && (best.moves[0].san.includes('#') || mateFor(input.evalBest, input.mover) != null))
    return LESSONS.missedMate
  if (played) {
    const reply = played.moves[1]
    if (reply?.captured && reply.to === played.moves[0].to && played.materialDelta <= -1)
      return LESSONS.hangingPiece
    if (played.materialDelta <= -1) return LESSONS.lostMaterial
  }
  if (best) {
    const move = best.moves[0]
    if (best.materialDelta >= 1 || (move.captured && best.materialDelta >= 0))
      return LESSONS.missedWin
    if (move.san.startsWith('O-O')) return LESSONS.kingSafety
    const backRank = input.mover === 'white' ? '1' : '8'
    if ((move.piece === 'n' || move.piece === 'b') && move.from[1] === backRank)
      return LESSONS.development
  }
  return LESSONS.plan
}

/** Patterns that came up more than once, most frequent first. */
export function recurringLessons(lessons: readonly Lesson[]): { lesson: Lesson; count: number }[] {
  const counts = new Map<LessonId, number>()
  for (const l of lessons) counts.set(l.id, (counts.get(l.id) ?? 0) + 1)
  return [...counts]
    .filter(([, n]) => n > 1)
    .sort((a, b) => b[1] - a[1])
    .map(([id, count]) => ({ lesson: LESSONS[id], count }))
}
