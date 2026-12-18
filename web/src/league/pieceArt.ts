import type { PieceCode } from './leagues.ts'

// The "Knubbel" set: its pieces have eyes, so they work as characters.
const files = import.meta.glob<string>('../board/pieces/knubbel/*.svg', {
  import: 'default',
  query: '?url',
  eager: true,
})

export type PieceImage = `${'w' | 'b'}${PieceCode}`

export const pieceUrl = (piece: PieceImage) => files[`../board/pieces/knubbel/${piece}.svg`]
