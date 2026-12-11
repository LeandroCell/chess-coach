import { Chess, type Square } from 'chess.js'
import type { Puzzle, PuzzleAttemptResult } from '../api/schema.gen.ts'

/**
 * Puzzle flow without UI: the opponent's triggering move is played first,
 * then the player moves; the backend checks every move (never this code).
 */
export type Phase = 'intro' | 'solving' | 'checking' | 'missed' | 'solved'

export interface PuzzleState {
  puzzle: Puzzle
  /** All moves played on the board so far (UCI), starting with the opponent's trigger. */
  line: string[]
  /** Only the player's moves (sent to the backend). */
  playerMoves: string[]
  phase: Phase
  /** Full solution once the backend sent it (player and opponent moves after the trigger). */
  solution: string[] | null
  /** Rating change of the first finished try (only that one counts). */
  ratingChange: { before: number; after: number } | null
  /** Wrong moves so far; the player may try again as often as they like. */
  misses: number
}

export function startPuzzle(puzzle: Puzzle): PuzzleState {
  return {
    puzzle,
    line: [],
    playerMoves: [],
    phase: 'intro',
    solution: null,
    ratingChange: null,
    misses: 0,
  }
}

/** The opponent's triggering move has been shown; the player is to move. */
export function triggerPlayed(state: PuzzleState): PuzzleState {
  return { ...state, line: [state.puzzle.opponentMove], phase: 'solving' }
}

/** The player made a move; waiting for the backend's verdict. */
export function playerMoved(state: PuzzleState, uci: string): PuzzleState {
  return {
    ...state,
    line: [...state.line, uci],
    playerMoves: [...state.playerMoves, uci],
    phase: 'checking',
  }
}

/** Apply the backend's answer to the last player move. */
export function applyResult(state: PuzzleState, result: PuzzleAttemptResult): PuzzleState {
  const ratingChange = result.ratingUpdate
    ? { before: result.ratingUpdate.before, after: result.ratingUpdate.after }
    : null
  const finished = {
    solution: result.solution ?? state.solution,
    ratingChange: state.ratingChange ?? ratingChange,
  }
  if (result.status === 'continue') {
    return {
      ...state,
      line: result.opponentReply ? [...state.line, result.opponentReply] : state.line,
      phase: 'solving',
    }
  }
  if (result.status === 'failed') {
    return { ...state, ...finished, phase: 'missed', misses: state.misses + 1 }
  }
  return { ...state, ...finished, phase: 'solved' }
}

/** Take the wrong move back; the player tries again from the same position. */
export function retry(state: PuzzleState): PuzzleState {
  if (state.phase !== 'missed') return state
  return {
    ...state,
    line: state.line.slice(0, -1),
    playerMoves: state.playerMoves.slice(0, -1),
    phase: 'solving',
  }
}

/**
 * The move the player should find now, if the solution is already known
 * (the backend sends it with the first finished try).
 */
export function expectedMove(state: PuzzleState): string | null {
  return state.solution?.[state.playerMoves.length * 2] ?? null
}

/**
 * Rough Chess.com equivalent of a Lichess puzzle rating, interpolated between
 * anchor points. Only an estimate for orientation (Lichess ratings run higher,
 * most at low levels); the anchors are a rule of thumb, not an official table.
 */
const CHESSCOM_ANCHORS: [lichess: number, chesscom: number][] = [
  [400, 100],
  [1000, 500],
  [1500, 1100],
  [2000, 1700],
  [2500, 2350],
  [3000, 2900],
]

export function chesscomEstimate(lichess: number): number {
  const a = CHESSCOM_ANCHORS
  if (lichess <= a[0][0]) return a[0][1]
  for (let i = 1; i < a.length; i++) {
    const [l0, c0] = a[i - 1]
    const [l1, c1] = a[i]
    if (lichess <= l1) return Math.round((c0 + ((lichess - l0) / (l1 - l0)) * (c1 - c0)) / 10) * 10
  }
  return a.at(-1)![1] + (lichess - a.at(-1)![0])
}

/** Board position after the given UCI moves from the puzzle FEN (chess.js only replays). */
export function positionAfter(fen: string, line: readonly string[]): Chess {
  const chess = new Chess(fen)
  for (const uci of line) {
    chess.move({
      from: uci.slice(0, 2) as Square,
      to: uci.slice(2, 4) as Square,
      promotion: uci.length > 4 ? uci[4] : undefined,
    })
  }
  return chess
}

/** The solution moves in SAN for display, starting after the trigger move. */
export function solutionSan(fen: string, trigger: string, solution: readonly string[]): string[] {
  const chess = positionAfter(fen, [trigger])
  return solution.map((uci) => {
    const move = chess.move({
      from: uci.slice(0, 2) as Square,
      to: uci.slice(2, 4) as Square,
      promotion: uci.length > 4 ? uci[4] : undefined,
    })
    return move.san
  })
}

/** German names for the most common Lichess themes; unknown ones stay as they are. */
const THEME_NAMES: Record<string, string> = {
  mate: 'Checkmate',
  mateIn1: 'Mate in 1',
  mateIn2: 'Mate in 2',
  mateIn3: 'Mate in 3',
  mateIn4: 'Mate in 4',
  fork: 'Gabel',
  pin: 'Fesselung',
  skewer: 'Spieß',
  hangingPiece: 'Hängende Figur',
  discoveredAttack: 'Abzugsangriff',
  doubleCheck: 'Doppelschach',
  sacrifice: 'Opfer',
  deflection: 'Ablenkung',
  attraction: 'Hinlenkung',
  trappedPiece: 'Gefangene Figur',
  backRankMate: 'Grundreihenmatt',
  smotheredMate: 'Ersticktes Matt',
  promotion: 'Umwandlung',
  advancedPawn: 'Weit vorgerückter Bauer',
  endgame: 'Endspiel',
  middlegame: 'Mittelspiel',
  opening: 'Eröffnung',
  short: 'Kurz',
  long: 'Lang',
  veryLong: 'Sehr lang',
  oneMove: 'Ein Zug',
  crushing: 'Vernichtend',
  advantage: 'Vorteil',
  equality: 'Ausgleich',
  defensiveMove: 'Verteidigung',
  quietMove: 'Stiller Zug',
  zugzwang: 'Zugzwang',
  intermezzo: 'Zwischenzug',
  kingsideAttack: 'Königsangriff',
  queensideAttack: 'Angriff am Damenflügel',
  exposedKing: 'Offener König',
  capturingDefender: 'Verteidiger schlagen',
  clearance: 'Räumung',
  interference: 'Verstellung',
  xRayAttack: 'Röntgenangriff',
  enPassant: 'En passant',
  castling: 'Rochade',
  master: 'Meisterpartie',
  rookEndgame: 'Turmendspiel',
  pawnEndgame: 'Bauernendspiel',
  queenEndgame: 'Damenendspiel',
  bishopEndgame: 'Läuferendspiel',
  knightEndgame: 'Springerendspiel',
}

/** Themes worth showing (length tags like "short" are left out). */
export function themeLabels(themes: readonly string[]): string[] {
  const hidden = new Set([
    'short',
    'long',
    'veryLong',
    'oneMove',
    'crushing',
    'advantage',
    'equality',
  ])
  return themes.filter((t) => !hidden.has(t)).map((t) => THEME_NAMES[t] ?? t)
}

/** Training choices; theme ids are Lichess theme names for GET /api/puzzles/next. */
export const TRAINING: { id: string; label: string; source: Puzzle['source']; theme?: string }[] = [
  { id: 'mixed', label: 'Gemischt', source: 'lichess' },
  { id: 'own', label: 'Eigene Fehler', source: 'own-game' },
  { id: 'fork', label: 'Gabel', source: 'lichess', theme: 'fork' },
  { id: 'pin', label: 'Fesselung', source: 'lichess', theme: 'pin' },
  { id: 'mateIn2', label: 'Mate in 2', source: 'lichess', theme: 'mateIn2' },
  { id: 'hangingPiece', label: 'Hängende Figur', source: 'lichess', theme: 'hangingPiece' },
  { id: 'endgame', label: 'Endspiel', source: 'lichess', theme: 'endgame' },
]

export type TrainingOption = (typeof TRAINING)[number]

/** Where a puzzle session starts, e.g. from a task of the daily plan. */
export interface PuzzleStart {
  source: Puzzle['source']
  theme?: string | null
}

/**
 * The training buttons, plus one for `start` if no button fits it (e.g. a motif
 * from the daily plan that has no button of its own).
 */
export function trainingOptions(start?: PuzzleStart | null): TrainingOption[] {
  if (!start || trainingFor(start, TRAINING)) return TRAINING
  const theme = start.theme ?? ''
  return [
    ...TRAINING,
    { id: `theme:${theme}`, label: THEME_NAMES[theme] ?? theme, source: start.source, theme },
  ]
}

/** Id of the training option that matches `start`, if any. */
export function trainingFor(
  start: PuzzleStart,
  options: readonly TrainingOption[] = trainingOptions(start),
): string | undefined {
  return options.find(
    (t) => t.source === start.source && (t.theme ?? null) === (start.theme ?? null),
  )?.id
}
