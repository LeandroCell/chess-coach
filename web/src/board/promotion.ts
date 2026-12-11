import type { Square } from 'chess.js'
import type { PromotionPiece, Side } from './game.ts'

/** Promotion choices, queen first; keys are the German initials (Dame, Springer, Turm, Läufer). */
export const CHOICES: { piece: PromotionPiece; role: string; name: string; key: string }[] = [
  { piece: 'q', role: 'queen', name: 'Dame', key: 'd' },
  { piece: 'n', role: 'knight', name: 'Springer', key: 's' },
  { piece: 'r', role: 'rook', name: 'Turm', key: 't' },
  { piece: 'b', role: 'bishop', name: 'Läufer', key: 'l' },
]

/** Where the four choices go: the target file, stacked from the board edge inwards. */
export function pickerLayout(square: Square, orientation: Side) {
  const file = square.charCodeAt(0) - 97
  const rank = Number(square[1])
  const column = orientation === 'white' ? file : 7 - file
  const atTop = (rank === 8) === (orientation === 'white')
  return { column, rows: CHOICES.map((_, i) => (atTop ? i : 7 - i)) }
}
