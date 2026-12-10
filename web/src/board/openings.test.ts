import { describe, expect, it } from 'vitest'
import { detectOpening, openingIndex } from './openings.ts'

const san = (line: string) => line.split(' ').map((s) => ({ san: s }))

describe('detectOpening', () => {
  it('builds the index from legal lines only', () => {
    expect(() => openingIndex()).not.toThrow()
    expect(openingIndex().size).toBeGreaterThan(50)
  })

  it.each([
    ['e4 d5 exd5 Qxd5', 'Scandinavian Defense'],
    ['e4 e5 Nf3 Nc6 Bc4', 'Italian Game'],
    ['e4 e5 Nf3 Nc6 Bc4 Bc5', 'Italian Game: Giuoco Piano'],
    ['e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5', 'Scotch Game: Classical Variation'],
    ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', 'Sicilian Defense: Najdorf Variation'],
    ['e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7', 'Two Knights Defense: Fried Liver Attack'],
    ['e4 e6 d4 d5 e5 c5', 'French Defense: Advance Variation'],
    ['e4 e5 Nf3 Nc6 Bc4 Nf6', 'Two Knights Defense'],
    ['e4 e5 Nf3 Nc6 d4 exd4 Nxd4', 'Scotch Game'],
    ['d4 d5 Bf4 Nf6 e3 e6', 'London System'],
    ['e4 c5 Nf3 d6', 'Sicilian Defense'],
    ['d4 d5 c4 e6 Nc3 Nf6', "Queen's Gambit Declined"],
  ])('%s -> %s', (moves, name) => {
    expect(detectOpening(san(moves))).toBe(name)
  })

  it('recognizes transpositions', () => {
    // London reached via 1.d4 Nf6 2.Nf3 d5 3.Bf4 instead of 1.d4 d5 2.Nf3 Nf6 3.Bf4
    expect(detectOpening(san('d4 Nf6 Nf3 d5 Bf4'))).toBe('London System')
  })

  it('keeps the last known name when the game leaves theory', () => {
    expect(detectOpening(san('e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O'))).toBe('Ruy Lopez: Morphy Defense')
  })

  it('names every possible first move', () => {
    const firsts = 'a3 a4 b3 b4 c3 c4 d3 d4 e3 e4 f3 f4 g3 g4 h3 h4 Na3 Nc3 Nf3 Nh3'
    for (const move of firsts.split(' ')) expect(detectOpening(san(move)), move).not.toBeNull()
  })

  it('returns null at the start position', () => {
    expect(detectOpening([])).toBeNull()
  })
})
