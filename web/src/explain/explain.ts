/**
 * Explains in words why the engine's move is better than the one played, in the
 * short, direct style of Chess.com's Game Review ("Das stellt deine Dame ein.").
 *
 * Only facts go in: Stockfish's lines and evaluations from the backend, and the
 * motifs the backend found in the best line. The lines are played through with
 * chess.js (rules only) to read off what happens on the board: material, mate,
 * forks, hanging pieces, castling, development. Nothing here evaluates a position.
 */
import { Chess, type Color as ChessColor, type Move, type PieceSymbol, type Square } from 'chess.js'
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
  /** Motifs the backend found in the best line (Lichess theme names), if known. */
  motifs?: readonly string[]
  /** Writes a SAN move for display (notation setting); default as is. */
  format?: (san: string) => string
  /** The user made the move ("du") or someone else (side name). Default: the user. */
  own?: boolean
}

/** How far a line is followed when counting material. */
const LOOKAHEAD = 6

const NAMES: Record<PieceSymbol, { name: string; plural: string; feminine: boolean }> = {
  p: { name: 'Bauer', plural: 'Bauern', feminine: false },
  n: { name: 'Springer', plural: 'Springer', feminine: false },
  b: { name: 'Läufer', plural: 'Läufer', feminine: false },
  r: { name: 'Turm', plural: 'Türme', feminine: false },
  q: { name: 'Dame', plural: 'Damen', feminine: true },
  k: { name: 'König', plural: 'Könige', feminine: false },
}

/** Accusative noun: "Bauern" for the pawn, else the name. */
const accNoun = (type: PieceSymbol) => (type === 'p' ? 'Bauern' : NAMES[type].name)

const sideWord = (side: Side) => (side === 'white' ? 'Weiß' : 'Schwarz')
const other = (side: Side): Side => (side === 'white' ? 'black' : 'white')
const color = (side: Side): ChessColor => (side === 'white' ? 'w' : 'b')

/** Material of one side minus the other's, in pawns. */
function balance(chess: Chess, side: Side): number {
  let sum = 0
  for (const row of chess.board())
    for (const sq of row) if (sq) sum += (sq.color === color(side) ? 1 : -1) * PIECE_VALUES[sq.type]
  return sum
}

/** Pieces a move attacks at once, worth naming as a fork; null if it is none. */
function forkTargets(chess: Chess, move: Move): PieceSymbol[] | null {
  const them: ChessColor = move.color === 'w' ? 'b' : 'w'
  // A forking piece that is simply taken (by the king or something cheaper) forks nothing.
  const takers = chess.attackers(move.to, them).map((sq) => chess.get(sq)!.type)
  if (takers.length > 0) {
    const defended = chess.isAttacked(move.to, move.color)
    const cheapest = Math.min(...takers.map((t) => (t === 'k' ? 0 : PIECE_VALUES[t])))
    if (!defended || cheapest < PIECE_VALUES[move.piece]) return null
  }
  const targets: PieceSymbol[] = []
  for (const row of chess.board())
    for (const sq of row) {
      if (!sq || sq.color !== them) continue
      if (!chess.attackers(sq.square as Square, move.color).includes(move.to)) continue
      if (sq.type === 'k') targets.push('k')
      else if (
        sq.type !== 'p' &&
        (PIECE_VALUES[sq.type] > PIECE_VALUES[move.piece] || !chess.isAttacked(sq.square, them))
      )
        targets.push(sq.type)
    }
  if (targets.length < 2 || targets.every((t) => t === 'k')) return null
  return targets.sort((a, b) =>
    a === 'k' ? -1 : b === 'k' ? 1 : PIECE_VALUES[b] - PIECE_VALUES[a],
  )
}

/** "König und Turm", "beide Türme", "König, Dame und Turm". */
export function targetWords(targets: readonly PieceSymbol[]): string {
  if (targets.length === 2 && targets[0] === targets[1]) return `beide ${NAMES[targets[0]].plural}`
  const names = targets.map((t) => NAMES[t].name)
  return `${names.slice(0, -1).join(', ')} und ${names.at(-1)}`
}

interface Step {
  move: Move
  /** Pieces this move forks, if any. */
  fork: PieceSymbol[] | null
  /** The captured piece had no defender before the capture. */
  undefended: boolean
}

interface Played {
  steps: Step[]
  /** Material change for the mover after the whole (shortened) line. */
  materialDelta: number
  /** The line ends in mate. */
  mate: boolean
}

/** Plays `first` and then up to LOOKAHEAD plies of `line`; stops at an illegal move. */
function playLine(fen: string, first: string, line: readonly string[], mover: Side): Played | null {
  const chess = new Chess(fen)
  const start = balance(chess, mover)
  const steps: Step[] = []
  const play = (san: string) => {
    const before = chess.fen()
    const move = chess.move(san)
    const undefended =
      !!move.captured && !new Chess(before).isAttacked(move.to, move.color === 'w' ? 'b' : 'w')
    steps.push({ move, fork: forkTargets(chess, move), undefended })
  }
  try {
    play(first)
  } catch {
    return null
  }
  // Follow the line; past LOOKAHEAD only while captures go on, so an exchange is complete.
  for (let i = 0; i < line.length && i < LOOKAHEAD + 4; i++) {
    if (i >= LOOKAHEAD && !steps.at(-1)?.move.captured) break
    try {
      play(line[i])
    } catch {
      break
    }
    if (chess.isCheckmate()) break
  }
  return { steps, materialDelta: balance(chess, mover) - start, mate: chess.isCheckmate() }
}

/** "einen Bauern", "zwei Bauern", "eine Figur", "etwa 4 Bauerneinheiten" (accusative). */
export function materialWords(pawns: number): string {
  const n = Math.round(pawns)
  if (n === 1) return 'einen Bauern'
  if (n === 2) return 'zwei Bauern'
  if (n === 3) return 'eine Figur'
  if (n === 4) return 'eine Figur und einen Bauern'
  if (n === 5) return 'einen Turm'
  if (n === 8) return 'einen Turm und eine Figur'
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

/** Evaluation from one side's view: "+1,2", "−0,4", "Mate in 3 für dich". */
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

/** Pawns from one side's view; mates count as ±100. */
function pawnsFor(value: Eval, side: Side): number {
  const sign = side === 'white' ? 1 : -1
  if (value.mate != null) return (value.mate === 0 ? 0 : Math.sign(value.mate)) * sign * 100
  return ((value.cp ?? 0) * sign) / 100
}

/** Rough standing, like the words under Chess.com's evaluation bar. */
type Standing = 'winning' | 'better' | 'equal' | 'worse' | 'losing'
function standing(pawns: number): Standing {
  if (pawns >= 3) return 'winning'
  if (pawns >= 1) return 'better'
  if (pawns > -1) return 'equal'
  if (pawns > -3) return 'worse'
  return 'losing'
}

/**
 * Material counted in a cut-off line, kept only if the evaluation agrees. A line can
 * stop in the middle of an exchange; a claim like "you lose two pawns" then has to be
 * backed by a drop in Stockfish's evaluation of at least 40 % of that material.
 */
function confirmed(material: number, input: ExplainInput): number {
  if (material < 1) return 0
  const drop = pawnsFor(input.evalBest, input.mover) - pawnsFor(input.evalPlayed, input.mover)
  return drop >= Math.min(material, 4) * 0.4 ? material : 0
}

/** Words that change with the point of view: "du" or "Schwarz". */
function voice(input: ExplainInput) {
  const own = input.own ?? true
  const name = sideWord(input.mover)
  const opp = sideWord(other(input.mover))
  /** Accusative of a piece: "deine Dame" / "die weiße Dame", "deinen Turm" / "den schwarzen Turm". */
  const piece = (type: PieceSymbol, owner: Side) => {
    const fem = NAMES[type].feminine
    if (own && owner === input.mover) return `${fem ? 'deine' : 'deinen'} ${accNoun(type)}`
    if (own) return `${fem ? 'die' : 'den'} ${accNoun(type)}`
    const adj = owner === 'white' ? 'weiß' : 'schwarz'
    return fem ? `die ${adj}e ${accNoun(type)}` : `den ${adj}en ${accNoun(type)}`
  }
  /** Nominative: "deine Dame" / "die weiße Dame", "dein Turm" / "der schwarze Turm". */
  const pieceNom = (type: PieceSymbol, owner: Side) => {
    const fem = NAMES[type].feminine
    if (own && owner === input.mover) return `${fem ? 'deine' : 'dein'} ${NAMES[type].name}`
    const adj = owner === 'white' ? 'weiß' : 'schwarz'
    return `${fem ? 'die' : 'der'} ${adj}e ${NAMES[type].name}`
  }
  return {
    own,
    name,
    opp,
    piece,
    pieceNom,
    loses: own ? 'verlierst du' : `verliert ${name}`,
    wins: own ? 'gewinnst du' : `gewinnt ${name}`,
    /** Subject first: "du gewinnst" / "Weiß gewinnt". */
    youWin: own ? 'du gewinnst' : `${name} gewinnt`,
    allows: own ? 'lässt du' : `lässt ${name}`,
  }
}

const formatter = (input: ExplainInput) => input.format ?? ((san: string) => san)

/** Position after the played move, for numbering the reply line. */
function afterFirst(input: ExplainInput): string {
  const chess = new Chess(input.fenBefore)
  chess.move(input.played)
  return chess.fen()
}

/** What goes wrong after the played move. */
function whyBad(input: ExplainInput, line: Played, bestLine: Played): string {
  const f = formatter(input)
  const v = voice(input)
  const played = f(input.played)
  const after = afterFirst(input)
  const own = line.steps[0].move
  const replies = line.steps.slice(1)
  const reply = replies[0]
  const replyText = (n = 1) =>
    lineText(
      replies.map((s) => s.move),
      after,
      n,
      f,
    )

  const mateIn = mateFor(input.evalPlayed, other(input.mover))
  if (mateIn != null && replies.length > 0) {
    return `Damit ${v.allows} Mate in ${mateIn} zu: ${replyText(2 * mateIn - 1)}.`
  }
  if (!reply) return `${played} verschlechtert die Stellung.`

  const lost = confirmed(-line.materialDelta, input)
  /** The total, unless it only repeats the piece just named. */
  const sum = (named: number) =>
    lost >= 1 && lost < 8.5 && Math.round(lost) !== named
      ? ` Unterm Strich ${v.loses} ${materialWords(lost)}.`
      : ''

  // The moved piece is taken back on its square.
  if (reply.move.captured && reply.move.to === own.to && lost >= 1) {
    const taken = reply.move.captured
    if (taken === 'p' && !own.captured) return `Das kostet einen Bauern: ${replyText()}.${sum(1)}`
    if (own.captured) {
      return `${played} nimmt zwar ${v.piece(own.captured, other(input.mover))}, aber nach ${replyText()} ist ${v.pieceNom(taken, input.mover)} weg.${sum(-1)}`
    }
    return `Das stellt ${v.piece(taken, input.mover)} ein: ${replyText()} schlägt ${NAMES[taken].feminine ? 'sie' : 'ihn'}.${sum(PIECE_VALUES[taken])}`
  }
  // Another piece was left hanging.
  if (reply.move.captured && reply.undefended && lost >= 1) {
    return `Danach hängt ${v.pieceNom(reply.move.captured, input.mover)} auf ${reply.move.to}: ${replyText()}.${sum(PIECE_VALUES[reply.move.captured])}`
  }
  // The opponent's answer forks.
  if (reply.fork && lost >= 1) {
    return `Danach kommt die Gabel ${replyText()}, die ${targetWords(reply.fork)} gleichzeitig angreift.${sum(-1)}`
  }
  const laterFork = replies.find((s, i) => i % 2 === 0 && i > 0 && s.fork)
  if (laterFork && lost >= 1) {
    const i = replies.indexOf(laterFork)
    return `Nach ${replyText(i + 1)} greift die Gabel ${targetWords(laterFork.fork!)} gleichzeitig an.${sum(-1)}`
  }
  if (lost >= 1) return `Danach ${v.loses} ${materialWords(lost)}: ${replyText(4)}.`

  // Nothing lost, but the best move would have won something.
  const best = bestLine.steps[0].move
  if (best.san.includes('#') || mateFor(input.evalBest, input.mover) != null)
    return v.own ? 'Damit verpasst du ein Matt.' : `Damit verpasst ${v.name} ein Matt.`
  if (confirmed(bestLine.materialDelta, input) >= 1)
    return v.own
      ? 'Damit lässt du eine Chance liegen.'
      : `Damit lässt ${v.name} eine Chance liegen.`

  // No material: say what happens to the standing.
  const before = standing(pawnsFor(input.evalBest, input.mover))
  const now = standing(pawnsFor(input.evalPlayed, input.mover))
  if (
    (before === 'winning' || before === 'better') &&
    (now === 'equal' || now === 'worse' || now === 'losing')
  ) {
    return `Damit ${v.own ? 'gibst du deinen' : `gibt ${v.name} den`} Vorteil aus der Hand: ${replyText(3)}.`
  }
  if (now === 'worse' || now === 'losing') {
    return `${v.opp} übernimmt die Initiative: ${replyText(3)}.`
  }
  return `${v.opp} antwortet am besten ${replyText(3)}.`
}

/** Motifs worth naming, most telling first; plain hanging pieces are said in words. */
const MOTIF_WORDS: Record<string, string> = {
  smotheredMate: 'ein ersticktes Matt',
  backRankMate: 'ein Grundreihenmatt',
  doubleCheck: 'ein Doppelschach',
  discoveredAttack: 'einen Abzugsangriff',
  fork: 'eine Gabel',
  skewer: 'einen Spieß',
  pin: 'eine Fesselung',
  deflection: 'eine Ablenkung',
  attraction: 'eine Hinlenkung',
  capturingDefender: 'das Schlagen des Verteidigers',
  trappedPiece: 'eine gefangene Figur',
  xRayAttack: 'einen Röntgenangriff',
  interference: 'eine Verstellung',
  clearance: 'eine Räumung',
  intermezzo: 'einen Zwischenzug',
  promotion: 'eine Umwandlung',
}

/** "eine Fesselung", or null if no motif is worth naming. */
function motifWords(motifs: readonly string[] | undefined): string | null {
  if (!motifs) return null
  const key = Object.keys(MOTIF_WORDS).find((m) => motifs.includes(m))
  return key ? MOTIF_WORDS[key] : null
}

/** What the engine's move achieves. */
function whyBest(input: ExplainInput, line: Played): string {
  const f = formatter(input)
  const v = voice(input)
  const best = f(input.best)
  const first = line.steps[0]
  const move = first.move
  const moves = line.steps.map((s) => s.move)
  const fen = input.fenBefore
  const mateIn = mateFor(input.evalBest, input.mover)
  const motif = motifWords(input.motifs)

  if (move.san.includes('#')) return `${best} wäre sofort Checkmate gewesen.`
  if (mateIn != null) {
    const how = motif && motif.includes('matt') ? ` durch ${motif}` : ''
    return `${best} erzwingt Mate in ${mateIn}${how}: ${lineText(moves, fen, 2 * mateIn - 1, f)}.`
  }
  const gain = confirmed(line.materialDelta, input)
  if (first.fork && gain >= 1)
    return `${best} ist eine Gabel gegen ${targetWords(first.fork)}, ${v.youWin} ${materialWords(gain)}.`
  // A fork later in the line, on one of the mover's own moves.
  const laterFork = line.steps.find((s, i) => i > 0 && i % 2 === 0 && s.fork)
  if (laterFork && gain >= 1) {
    const i = line.steps.indexOf(laterFork)
    return `Nach ${lineText(moves, fen, i, f)} kommt die Gabel ${f(laterFork.move.san)} gegen ${targetWords(laterFork.fork!)}, und ${v.youWin} ${materialWords(gain)}.`
  }
  if (gain >= 1) {
    if (move.captured && first.undefended && gain <= PIECE_VALUES[move.captured] + 0.5) {
      const fem = NAMES[move.captured].feminine
      return `${best} schlägt ${fem ? 'die ungedeckte' : 'den ungedeckten'} ${accNoun(move.captured)} auf ${move.to}, einfach so.`
    }
    const via = motif ? ` mit ${motif}` : ''
    return `${best} gewinnt${via} ${materialWords(gain)}: ${lineText(moves, fen, 4, f)}.`
  }
  if (move.captured && gain >= 0) {
    const art = NAMES[move.captured].feminine ? 'die' : 'den'
    const trade = line.steps[1]?.move
    if (move.captured !== 'p' && trade?.captured && trade.to === move.to) {
      return move.captured === 'q'
        ? `${best} tauscht die Damen: ${lineText(moves, fen, 2, f)}.`
        : `${best} tauscht ${art} ${accNoun(move.captured)} ab und hält die Stellung zusammen.`
    }
    return `${best} schlägt ${art} ${accNoun(move.captured)} auf ${move.to}, ohne etwas herzugeben.`
  }
  if (move.san.startsWith('O-O')) return `${best} bringt den König in Sicherheit.`
  const backRank = input.mover === 'white' ? '1' : '8'
  if (
    (move.piece === 'n' || move.piece === 'b') &&
    move.from[1] === backRank &&
    !move.san.includes('+')
  ) {
    return `${best} bringt ${move.piece === 'n' ? 'den Springer' : 'den Läufer'} ins Spiel.`
  }
  const keep = standing(pawnsFor(input.evalBest, input.mover))
  const verb =
    keep === 'winning'
      ? 'hält den Gewinn fest'
      : keep === 'better'
        ? 'behält die bessere Stellung'
        : keep === 'equal'
          ? 'hält die Stellung im Gleichgewicht'
          : 'ist die zäheste Verteidigung'
  return `${best} ${verb}${motif ? `, das Motiv ist ${motif}` : ''}: ${lineText(moves, fen, 3, f)}.`
}

/**
 * Two short sentences: what goes wrong after the played move and what the best
 * move does. The evaluation is left to the bar. Null if the lines cannot be played.
 */
export function explainMistake(input: ExplainInput): string | null {
  const playedLine = playLine(input.fenBefore, input.played, input.playedLine, input.mover)
  const bestLine = playLine(input.fenBefore, input.best, input.bestLine, input.mover)
  if (!playedLine || !bestLine) return null
  return `${whyBad(input, playedLine, bestLine)} ${whyBest(input, bestLine)}`
}

// --- Good moves: what a move does, for every move that is no mistake ---------

export type GoodQuality = 'brilliant' | 'great' | 'best' | 'excellent' | 'good' | 'book'

export interface GoodMoveInput {
  /** Position before the move. */
  fenBefore: string
  mover: Side
  /** Move that was played, SAN. */
  played: string
  quality: GoodQuality
  /** Engine line after the played move (the opponent's best reply first), SAN. */
  playedLine: readonly string[]
  /** Engine's best move in the position before and its line, SAN. */
  best: string
  bestLine: readonly string[]
  /** Evaluations before the move and after it, White's view. */
  evalBefore: Eval
  evalPlayed: Eval
  /** Evaluations of the engine's first and second choice in the position before, White's view. */
  evalBest: Eval
  evalSecond?: Eval
  /** The opponent's previous move, SAN, and the piece it took, to recognise a recapture. */
  previous?: string
  previousCaptured?: PieceSymbol
  format?: (san: string) => string
}

/** Central squares a pawn claims with a single move. */
const CENTRE = new Set(['d4', 'e4', 'd5', 'e5', 'c4', 'c5'])

/** Quiet moves without a clear point; varied so the panel does not repeat itself. */
const QUIET = ['ist ein ruhiger, solider Zug', 'stellt * besser hin', 'hält alles zusammen']
const isQuiet = (text: string) =>
  QUIET.some((q) => new RegExp(`^${q.replace('*', '.+')}`).test(text))

interface DoesOptions {
  evalBefore: Eval
  /** Evaluation that goes with the move: after it, or the engine line's value before it. */
  evalAfter: Eval
  /** `evalAfter` was taken before the move, so a mate count includes the move itself. */
  evalBeforeMove?: boolean
  previous?: string
  previousCaptured?: PieceSymbol
  format: (s: string) => string
}

/** "die Dame", "den Turm": accusative with article. */
const withArticle = (type: PieceSymbol) =>
  `${NAMES[type].feminine ? 'die' : 'den'} ${accNoun(type)}`

/** Is the piece on `square` attacked for profit by `by` (undefended, or by something cheaper)? */
function inDanger(chess: Chess, square: Square, by: ChessColor): boolean {
  const piece = chess.get(square)
  if (!piece || piece.type === 'k') return false
  const takers = chess.attackers(square, by).map((sq) => chess.get(sq)!.type)
  if (takers.length === 0) return false
  if (!chess.isAttacked(square, piece.color)) return true
  return takers.some((t) => t !== 'k' && PIECE_VALUES[t] < PIECE_VALUES[piece.type])
}

/** A file without pawns ("offene") or without own pawns ("halboffene"); null otherwise. */
function fileKind(chess: Chess, file: string, own: ChessColor): string | null {
  let ownPawn = false
  let anyPawn = false
  for (let rank = 1; rank <= 8; rank++) {
    const p = chess.get(`${file}${rank}` as Square)
    if (p?.type === 'p') {
      anyPawn = true
      if (p.color === own) ownPawn = true
    }
  }
  if (!anyPawn) return 'offene'
  return ownPawn ? null : 'halboffene'
}

/** No enemy pawn in front of the pawn on its own or a neighbouring file. */
function isPassed(chess: Chess, square: Square, own: ChessColor): boolean {
  const file = square.charCodeAt(0)
  const rank = Number(square[1])
  for (const df of [-1, 0, 1]) {
    const f = String.fromCharCode(file + df)
    if (f < 'a' || f > 'h') continue
    for (let r = 1; r <= 8; r++) {
      const ahead = own === 'w' ? r > rank : r < rank
      if (!ahead) continue
      const p = chess.get(`${f}${r}` as Square)
      if (p?.type === 'p' && p.color !== own) return false
    }
  }
  return true
}

/** What a move does on the board, as the predicate of a sentence ("bringt den Springer ins Spiel"). */
function moveDoes(
  fen: string,
  san: string,
  line: readonly string[],
  mover: Side,
  opts: DoesOptions,
): string | null {
  const played = playLine(fen, san, line, mover)
  if (!played) return null
  const f = opts.format
  const first = played.steps[0]
  const move = first.move
  const moves = played.steps.map((s) => s.move)
  const before = new Chess(fen)
  const after = new Chess(afterMove(fen, san))
  const us = move.color
  const them: ChessColor = us === 'w' ? 'b' : 'w'

  if (move.san.includes('#')) return 'setzt matt'
  const mate = mateFor(opts.evalAfter, mover)
  if (mate != null) {
    const n = opts.evalBeforeMove ? mate : mate + 1
    return `erzwingt Mate in ${n}: ${lineText(moves, fen, 2 * n - 1, f)}`
  }
  // Material counts only when the evaluation rises with it (a cut line may stop mid-exchange).
  const rise = pawnsFor(opts.evalAfter, mover) - pawnsFor(opts.evalBefore, mover)
  const gain = played.materialDelta >= 1 && rise >= Math.min(played.materialDelta, 4) * 0.4
  if (first.fork) return `ist eine Gabel gegen ${targetWords(first.fork)}`
  if (move.promotion) return 'wandelt in eine Dame um'
  if (move.captured) {
    const prevTo = opts.previous?.replace(/[+#]$/, '').slice(-2)
    if (opts.previousCaptured && prevTo === move.to) {
      const diff = PIECE_VALUES[move.captured] - PIECE_VALUES[opts.previousCaptured]
      if (diff >= 1)
        return `schlägt zurück und gewinnt ${withArticle(move.captured)} für ${withArticle(opts.previousCaptured)}`
      if (diff > -1) return 'schlägt zurück, das Material ist wieder ausgeglichen'
      return 'schlägt zurück'
    }
    if (first.undefended)
      return `schlägt ${NAMES[move.captured].feminine ? 'die ungedeckte' : 'den ungedeckten'} ${accNoun(move.captured)} auf ${move.to}`
    const reply = played.steps[1]?.move
    if (reply?.captured && reply.to === move.to && move.captured !== 'p')
      return move.captured === 'q'
        ? 'tauscht die Damen'
        : `tauscht ${withArticle(move.captured)} ab`
    return `schlägt ${withArticle(move.captured)} auf ${move.to}`
  }
  if (gain) return `gewinnt ${materialWords(played.materialDelta)}: ${lineText(moves, fen, 4, f)}`
  if (move.san.startsWith('O-O')) return 'bringt den König in Sicherheit'
  if (before.inCheck()) return move.piece === 'k' ? 'geht aus dem Schach' : 'pariert das Schach'
  if (move.san.includes('+')) return 'gibt Schach'
  if (move.piece !== 'k') {
    const threat = attacked(fen, move)
    if (threat) return `greift ${threat} an`
  }
  // The moved piece was in danger and is safe now.
  if (inDanger(before, move.from, them) && !inDanger(after, move.to, them))
    return `bringt ${withArticle(move.piece)} in Sicherheit`
  // An own piece in danger is covered now.
  for (const row of after.board())
    for (const sq of row) {
      if (!sq || sq.color !== us || sq.square === move.to || sq.type === 'k') continue
      if (inDanger(before, sq.square, them) && !inDanger(after, sq.square, them))
        return `deckt ${withArticle(sq.type)} auf ${sq.square}`
    }
  const backRank = mover === 'white' ? '1' : '8'
  if ((move.piece === 'n' || move.piece === 'b') && move.from[1] === backRank)
    return `bringt ${move.piece === 'n' ? 'den Springer' : 'den Läufer'} ins Spiel`
  if (move.piece === 'r' && move.from[0] !== move.to[0]) {
    const kind = fileKind(after, move.to[0], us)
    if (kind) return `stellt den Turm auf die ${kind} ${move.to[0]}-Linie`
  }
  if (move.piece === 'p') {
    const king = after.findPiece({ type: 'k', color: us })[0]
    const luft = us === 'w' ? ['h3', 'g3', 'a3', 'b3'] : ['h6', 'g6', 'a6', 'b6']
    if (
      king &&
      luft.includes(move.to) &&
      king[1] === backRank &&
      Math.abs(king.charCodeAt(0) - move.to.charCodeAt(0)) <= 1
    )
      return 'schafft dem König Luft'
    if (CENTRE.has(move.to)) return 'besetzt das Zentrum'
    const rank = Number(move.to[1])
    if ((us === 'w' ? rank >= 5 : rank <= 4) && isPassed(after, move.to, us))
      return 'schiebt den Freibauern vor'
  }
  if (
    move.piece === 'k' &&
    after
      .board()
      .flat()
      .filter((p) => p && p.type !== 'p').length <= 6
  )
    return 'holt den König ins Spiel'
  // Pawns are not "placed better"; use the other phrases for them.
  const pick = (move.from.charCodeAt(0) + Number(move.to[1])) % QUIET.length
  const quiet = QUIET[move.piece === 'p' && pick === 1 ? 0 : pick].replace(
    '*',
    withArticle(move.piece),
  )
  const reply = moves.slice(1, 3)
  return reply.length > 0
    ? `${quiet}, Stockfish erwartet ${lineText(reply, after.fen(), 2, f)}`
    : quiet
}

/** Position after one move. */
function afterMove(fen: string, san: string): string {
  const chess = new Chess(fen)
  chess.move(san)
  return chess.fen()
}

/** "die Dame auf d5": the most valuable piece the moved piece now attacks for profit. */
function attacked(fen: string, move: Move): string | null {
  const chess = new Chess(afterMove(fen, move.san))
  const them: ChessColor = move.color === 'w' ? 'b' : 'w'
  // A piece that can simply be taken threatens nothing.
  if (inDanger(chess, move.to, them)) return null
  let target: { type: PieceSymbol; square: string } | null = null
  for (const row of chess.board())
    for (const sq of row) {
      if (!sq || sq.color !== them || sq.type === 'k' || sq.type === 'p') continue
      if (!chess.attackers(sq.square, move.color).includes(move.to)) continue
      const profitable =
        PIECE_VALUES[sq.type] > PIECE_VALUES[move.piece] || !chess.isAttacked(sq.square, them)
      if (profitable && (!target || PIECE_VALUES[sq.type] > PIECE_VALUES[target.type]))
        target = { type: sq.type, square: sq.square }
    }
  return target && `${withArticle(target.type)} auf ${target.square}`
}

/**
 * One or two short sentences for a move that is no mistake: what it does, and for a
 * merely good one what was even more precise. Null if the move cannot be played.
 */
export function explainGoodMove(input: GoodMoveInput): string | null {
  const f = input.format ?? ((san: string) => san)
  const played = f(input.played)
  if (new Chess(input.fenBefore).moves().length === 1)
    return `${played} war der einzige legale Zug.`
  const does = moveDoes(input.fenBefore, input.played, input.playedLine, input.mover, {
    evalBefore: input.evalBefore,
    evalAfter: input.evalPlayed,
    previous: input.previous,
    previousCaptured: input.previousCaptured,
    format: f,
  })
  if (!does) return null
  const parts: string[] = []
  const gap =
    input.evalSecond != null
      ? pawnsFor(input.evalBest, input.mover) - pawnsFor(input.evalSecond, input.mover)
      : 0
  if (input.quality === 'brilliant') parts.push('Ein Opfer, das sich lohnt.')
  else if (input.quality === 'great' && gap >= 1.5) parts.push('Hier gab es nur einen guten Zug.')
  parts.push(`${played} ${does}.`)
  if ((input.quality === 'good' || input.quality === 'excellent') && input.best !== input.played) {
    const better = moveDoes(input.fenBefore, input.best, input.bestLine, input.mover, {
      evalBefore: input.evalBefore,
      evalAfter: input.evalBest,
      evalBeforeMove: true,
      format: f,
    })
    const quiet = !better || isQuiet(better) || better === does
    parts.push(
      quiet
        ? `Noch genauer war ${f(input.best)}.`
        : `Noch genauer war ${f(input.best)}, das ${better}.`,
    )
  }
  return parts.join(' ')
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
  if (
    best &&
    (best.steps[0].move.san.includes('#') || mateFor(input.evalBest, input.mover) != null)
  )
    return LESSONS.missedMate
  if (played) {
    const reply = played.steps[1]?.move
    if (
      reply?.captured &&
      reply.to === played.steps[0].move.to &&
      confirmed(-played.materialDelta, input) >= 1
    )
      return LESSONS.hangingPiece
    if (confirmed(-played.materialDelta, input) >= 1) return LESSONS.lostMaterial
  }
  if (best) {
    const move = best.steps[0].move
    if (
      confirmed(best.materialDelta, input) >= 1 ||
      (move.captured && best.steps[0].undefended && best.materialDelta >= 0)
    )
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
