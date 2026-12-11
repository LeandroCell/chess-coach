import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js'
import type { Side } from './game.ts'

// "Frei ziehen" on the free board: any piece may go anywhere. chess.js does the
// board bookkeeping (put/remove, attacks); only the FEN fields around it are set here.

export interface FreeStep {
  from: Square
  to: Square
  san: string
  /** Position after the move. */
  fen: string
  /** True if the move breaks the rules (not a legal chess.js move). */
  free: boolean
}

/** chess.js without its position checks, so odd positions can be loaded. */
export const loose = (fen: string) => new Chess(fen, { skipValidation: true })

const LETTER: Record<PieceSymbol, string> = { p: '', n: 'N', b: 'B', r: 'R', q: 'Q', k: 'K' }
const other = (color: Color): Color => (color === 'w' ? 'b' : 'w')

/** Castling rights that still fit king and rooks on their home squares. */
function castlingRights(chess: Chess, before: string): string {
  const at = (square: Square, type: PieceSymbol, color: Color) => {
    const piece = chess.get(square)
    return piece?.type === type && piece.color === color
  }
  const keep = {
    K: at('e1', 'k', 'w') && at('h1', 'r', 'w'),
    Q: at('e1', 'k', 'w') && at('a1', 'r', 'w'),
    k: at('e8', 'k', 'b') && at('h8', 'r', 'b'),
    q: at('e8', 'k', 'b') && at('a8', 'r', 'b'),
  }
  const rights = [...before].filter((c) => keep[c as keyof typeof keep]).join('')
  return rights || '-'
}

/**
 * Plays from -> to. A legal move is played normally (with castling, en passant,
 * queen on promotion). Anything else is moved by hand: the piece jumps, whatever
 * stood there is gone and the other colour is to move. Refused (null): empty
 * square, capturing a king, or a pawn onto its own back rank.
 */
export function freeMove(fen: string, from: Square, to: Square): FreeStep | null {
  if (from === to) return null
  const chess = loose(fen)
  const piece = chess.get(from)
  if (!piece) return null
  if (piece.color === chess.turn()) {
    try {
      const move = chess.move({ from, to, promotion: 'q' })
      return { from, to, san: move.san, fen: chess.fen(), free: false }
    } catch {
      // not legal: move it by hand below
    }
  }
  const target = chess.get(to)
  if (target?.type === 'k') return null
  const rank = to[1]
  if (piece.type === 'p' && rank === (piece.color === 'w' ? '1' : '8')) return null
  const promotes = piece.type === 'p' && rank === (piece.color === 'w' ? '8' : '1')

  chess.remove(from)
  chess.remove(to)
  chess.put({ type: promotes ? 'q' : piece.type, color: piece.color }, to)
  const fields = fen.split(' ')
  const board = chess.fen().split(' ')[0]
  const fullmove = Number(fields[5] ?? 1) + (piece.color === 'b' ? 1 : 0)
  const next = [
    board,
    other(piece.color),
    castlingRights(chess, fields[2] ?? '-'),
    '-',
    '0',
    fullmove,
  ]
  const san = `${LETTER[piece.type]}${from}${target ? 'x' : '-'}${to}${promotes ? '=Q' : ''}`
  return { from, to, san, fen: next.join(' '), free: true }
}

const NAME: Record<Color, string> = { w: 'Weiß', b: 'Schwarz' }

/**
 * Why Stockfish cannot look at this position, in plain German, or null if it can.
 * Mirrors the backend check (python-chess `Board.is_valid`) for what free moves can cause.
 */
export function engineProblem(fen: string): string | null {
  const chess = loose(fen)
  const kings: Record<Color, Square[]> = { w: [], b: [] }
  for (const row of chess.board())
    for (const square of row) if (square?.type === 'k') kings[square.color].push(square.square)
  for (const color of ['w', 'b'] as const) {
    if (kings[color].length !== 1) return `${NAME[color]} braucht genau einen König.`
  }
  const waiting = other(chess.turn())
  if (chess.isAttacked(kings[waiting][0], chess.turn()))
    return `${NAME[waiting]} steht im Schach, aber ${NAME[chess.turn()]} ist am Zug – der König könnte geschlagen werden. Das kann keine Engine bewerten.`
  const checkers = chess.attackers(kings[chess.turn()][0], waiting)
  if (checkers.length > 2)
    return 'Mehr als zwei Figuren geben gleichzeitig Schach – das kann keine Engine bewerten.'
  return null
}

export const sideOf = (color: Color): Side => (color === 'w' ? 'white' : 'black')
