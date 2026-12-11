import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { openingDetail } from '../games/openingName.ts'
import { THEORY, theoryFor } from './openingTheory.ts'

const lines = Object.entries(THEORY).flatMap(([family, t]) => [
  [family, t.line] as const,
  ...(t.variations ?? [])
    .filter((v) => v.line)
    .map((v) => [`${family}: ${v.match}`, v.line!] as const),
])

describe('opening theory', () => {
  it.each(lines)('%s has a legal main line', (_, line) => {
    const chess = new Chess()
    for (const san of line) expect(() => chess.move(san)).not.toThrow()
  })

  it('finds the variation note for real Chess.com names', () => {
    const { family, variation } = openingDetail('Scandinavian Defense Modern Variation 3.Nf3 Nxd5')
    expect(theoryFor(family, variation)?.variationIdea).toMatch(/Springer/)
    expect(theoryFor('Scotch Game', null)?.variationIdea).toBeUndefined()
    expect(theoryFor('Unknown Opening', null)).toBeNull()
  })

  it('covers the families of the opening table', () => {
    const names = [
      'Bishops Opening 2...Nc6',
      'Petrovs Defense Steinitz Attack',
      'Giuoco Piano Game Giuoco Pianissimo Italian Four Knights Variation 5...d6',
      'Van t Kruijs Opening 1...d5',
    ]
    for (const name of names) expect(theoryFor(openingDetail(name).family, null)).not.toBeNull()
  })
})
