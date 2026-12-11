import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { explainOpeningMove } from './openingMoves.ts'

/** Explanation of the last move of `line`. */
function explainLast(line: string[]) {
  const chess = new Chess()
  for (const san of line.slice(0, -1)) chess.move(san)
  const previous = chess.history({ verbose: true }).at(-1)
  return explainOpeningMove(chess.fen(), line.at(-1)!, previous)
}

describe('explainOpeningMove', () => {
  it('names central pawn moves', () => {
    expect(explainLast(['e4'])).toMatch(/Weiß besetzt mit dem Bauern das Zentrum \(e4\)/)
  })

  it('explains development and centre control', () => {
    expect(explainLast(['e4', 'e5', 'Nf3'])).toMatch(/entwickelt den Springer nach f3/)
    expect(explainLast(['e4', 'e5', 'Nf3'])).toMatch(/greift den Bauern auf e5 an/)
  })

  it('spots the London bishop and a pin', () => {
    expect(explainLast(['d4', 'd5', 'Bf4'])).toMatch(/entwickelt den Läufer nach f4/)
    expect(explainLast(['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4'])).toMatch(
      /fesselt den Springer auf c3 an den König/,
    )
  })

  it('explains castling, fianchetto and recaptures', () => {
    expect(explainLast(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O'])).toMatch(/rochiert kurz/)
    expect(explainLast(['Nf3', 'd5', 'g3', 'Nf6', 'Bg2'])).toMatch(/Fianchetto/)
    expect(explainLast(['e4', 'd5', 'exd5', 'Qxd5'])).toMatch(/schlägt zurück/)
  })

  it('covers every move of a long line without throwing', () => {
    const line = [
      'd4',
      'd5',
      'Bf4',
      'Nf6',
      'e3',
      'c5',
      'c3',
      'Nc6',
      'Nd2',
      'e6',
      'Ngf3',
      'Bd6',
      'Bg3',
      'O-O',
      'Bd3',
      'b6',
      'Ne5',
      'Bb7',
      'f4',
      'Ne7',
    ]
    const chess = new Chess()
    for (const san of line) {
      expect(explainOpeningMove(chess.fen(), san).length).toBeGreaterThan(10)
      chess.move(san)
    }
  })
})
