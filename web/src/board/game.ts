import { Chess, type Square } from 'chess.js'

// All chess rules come from chess.js (web/CLAUDE.md: no hand-written chess logic).
// This module only adapts chess.js to what the board UI needs.

export type PromotionPiece = 'q' | 'r' | 'b' | 'n'
export type Side = 'white' | 'black'

export interface PlayedMove {
  from: Square
  to: Square
  promotion?: PromotionPiece
  san: string
}

export type GameStatus =
  | { kind: 'playing'; turn: Side; inCheck: boolean }
  | { kind: 'checkmate'; winner: Side }
  | {
      kind: 'draw'
      reason: 'stalemate' | 'insufficient material' | 'threefold repetition' | '50-move rule'
    }

export const toSide = (color: 'w' | 'b'): Side => (color === 'w' ? 'white' : 'black')

/** Rebuilds the position from the start position and the moves played so far. */
export function replay(moves: readonly PlayedMove[], startFen?: string): Chess {
  const chess = new Chess(startFen)
  for (const { from, to, promotion } of moves) chess.move({ from, to, promotion })
  return chess
}

/** Legal target squares per origin square, in the shape chessground expects. */
export function legalDests(chess: Chess): Map<Square, Square[]> {
  const dests = new Map<Square, Square[]>()
  for (const move of chess.moves({ verbose: true })) {
    dests.set(move.from, [...(dests.get(move.from) ?? []), move.to])
  }
  return dests
}

/** True if moving from -> to is a legal pawn move that needs a promotion piece. */
export function needsPromotion(chess: Chess, from: Square, to: Square): boolean {
  return chess
    .moves({ square: from, verbose: true })
    .some((move) => move.to === to && move.promotion !== undefined)
}

/** Returns the new move list, or null if the move is illegal. */
export function playMove(
  moves: readonly PlayedMove[],
  from: Square,
  to: Square,
  promotion?: PromotionPiece,
  startFen?: string,
): PlayedMove[] | null {
  const chess = replay(moves, startFen)
  try {
    const move = chess.move({ from, to, promotion })
    return [
      ...moves,
      { from, to, promotion: move.promotion as PromotionPiece | undefined, san: move.san },
    ]
  } catch {
    return null
  }
}

export function gameStatus(chess: Chess): GameStatus {
  if (chess.isCheckmate())
    return { kind: 'checkmate', winner: toSide(chess.turn() === 'w' ? 'b' : 'w') }
  if (chess.isStalemate()) return { kind: 'draw', reason: 'stalemate' }
  if (chess.isInsufficientMaterial()) return { kind: 'draw', reason: 'insufficient material' }
  if (chess.isThreefoldRepetition()) return { kind: 'draw', reason: 'threefold repetition' }
  if (chess.isDrawByFiftyMoves()) return { kind: 'draw', reason: '50-move rule' }
  return { kind: 'playing', turn: toSide(chess.turn()), inCheck: chess.inCheck() }
}

export interface MoveCell {
  san: string
  /** Position index after this move: 1 = after the first move. */
  ply: number
}

export interface MoveRow {
  number: number
  white: MoveCell
  black?: MoveCell
}

/** Groups SAN moves into numbered rows: 1. e4 e5, 2. Nf3 ... */
export function moveRows(moves: readonly { san: string }[]): MoveRow[] {
  const rows: MoveRow[] = []
  for (let i = 0; i < moves.length; i += 2) {
    rows.push({
      number: i / 2 + 1,
      white: { san: moves[i].san, ply: i + 1 },
      black: moves[i + 1] && { san: moves[i + 1].san, ply: i + 2 },
    })
  }
  return rows
}

export type PieceSymbol = 'p' | 'n' | 'b' | 'r' | 'q' | 'k'

/** Usual piece values, only for showing who is ahead in material. */
export const PIECE_VALUES: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

export interface MaterialInfo {
  /** Pieces each side has captured (so `white` lists black pieces), most valuable first. */
  captured: Record<Side, PieceSymbol[]>
  /** Material lead per side; 0 for the side that is behind or level. */
  lead: Record<Side, number>
}

/** Captured pieces from the move history (chess.js), material lead from the board. */
export function materialInfo(chess: Chess): MaterialInfo {
  const captured: Record<Side, PieceSymbol[]> = { white: [], black: [] }
  for (const move of chess.history({ verbose: true })) {
    if (move.captured) captured[toSide(move.color)].push(move.captured)
  }
  const byValue = (a: PieceSymbol, b: PieceSymbol) => PIECE_VALUES[b] - PIECE_VALUES[a]
  captured.white.sort(byValue)
  captured.black.sort(byValue)

  let balance = 0 // white minus black
  for (const row of chess.board()) {
    for (const square of row) {
      if (square) balance += (square.color === 'w' ? 1 : -1) * PIECE_VALUES[square.type]
    }
  }
  return {
    captured,
    lead: { white: Math.max(balance, 0), black: Math.max(-balance, 0) },
  }
}
