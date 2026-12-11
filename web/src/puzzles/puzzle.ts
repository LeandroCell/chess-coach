import { Chess, type Square } from 'chess.js'
import type { Puzzle, PuzzleAttemptResult } from '../api/schema.gen.ts'

/**
 * Puzzle flow without UI: the opponent's triggering move is played first,
 * then the player moves; the backend checks every move (never this code).
 */
export type Phase = 'intro' | 'solving' | 'checking' | 'solved' | 'failed'

export interface PuzzleState {
  puzzle: Puzzle
  /** All moves played on the board so far (UCI), starting with the opponent's trigger. */
  line: string[]
  /** Only the player's moves (sent to the backend). */
  playerMoves: string[]
  phase: Phase
  /** Full solution once finished (player and opponent moves after the trigger). */
  solution: string[] | null
  ratingChange: { before: number; after: number } | null
}

export function startPuzzle(puzzle: Puzzle): PuzzleState {
  return {
    puzzle,
    line: [],
    playerMoves: [],
    phase: 'intro',
    solution: null,
    ratingChange: null,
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
  if (result.status === 'continue') {
    return {
      ...state,
      line: result.opponentReply ? [...state.line, result.opponentReply] : state.line,
      phase: 'solving',
    }
  }
  return { ...state, phase: result.status, solution: result.solution, ratingChange }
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
  mate: 'Matt',
  mateIn1: 'Matt in 1',
  mateIn2: 'Matt in 2',
  mateIn3: 'Matt in 3',
  mateIn4: 'Matt in 4',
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
  { id: 'mateIn2', label: 'Matt in 2', source: 'lichess', theme: 'mateIn2' },
  { id: 'hangingPiece', label: 'Hängende Figur', source: 'lichess', theme: 'hangingPiece' },
  { id: 'endgame', label: 'Endspiel', source: 'lichess', theme: 'endgame' },
]
