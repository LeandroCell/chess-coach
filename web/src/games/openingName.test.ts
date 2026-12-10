import { describe, expect, it } from 'vitest'
import { openingDetail, openingName } from './openingName.ts'

describe('openingName', () => {
  it.each([
    // Real Chess.com names from imported games
    ['Queens Pawn Opening Accelerated London System 2...Nf6 3.e3', 'London System'],
    ['Scandinavian Defense Modern Variation 3.Nf3 Nxd5', 'Scandinavian Defense'],
    ['Scandinavian Defense Closed', 'Scandinavian Defense'],
    ['Scotch Game 3...d6', 'Scotch Game'],
    ['Petrovs Defense Steinitz Attack', 'Petrov Defense'],
    ['Giuoco Piano Game Four Knights Game', 'Italian Game'],
    ['Giuoco Piano Game Giuoco Pianissimo Italian Four Knights Variation 5...d6', 'Italian Game'],
    ['English Opening Reversed Sicilian Closed', 'English Opening'],
    ['Queens Gambit Declined Chigorin Defense 3.e3', "Queen's Gambit Declined"],
    ['Queens Pawn Opening Zukertort Chigorin Variation', "Queen's Pawn Opening"],
    ['Kings Pawn Opening Leonardis Variation', "King's Pawn Opening"],
    ['Van t Kruijs Opening 1...d5', "Van 't Kruijs Opening"],
    ['Indian Game Tartakower Defense 3.g3 g6', 'Indian Game'],
    ['French Defense Normal Variation 2...d5 3.Nc3', 'French Defense'],
    ['Center Game', 'Center Game'],
    ['Pirc Defense 2.Bc4', 'Pirc Defense'],
    // Lichess style with apostrophes and colons
    ['Italian Game: Blackburne-Kostić Gambit', 'Italian Game'],
    ["King's Indian Defense: Classical Variation", "King's Indian Defense"],
    ['Caro-Kann Defense: Advance Variation', 'Caro-Kann Defense'],
  ])('%s -> %s', (name, expected) => {
    expect(openingName(name)).toBe(expected)
  })

  it('shortens unknown names to the family', () => {
    expect(openingName('Mieses Opening Reversed Rat 2...e5')).toBe('Mieses Opening')
    expect(openingName('Some Weird Line 1.e4')).toBe('Some Weird Line')
  })

  it('handles missing names', () => {
    expect(openingName(null)).toBe('Unbekannte Eröffnung')
    expect(openingName('  ')).toBe('Unbekannte Eröffnung')
  })
})

describe('openingDetail', () => {
  it.each([
    ['Scandinavian Defense Modern Variation 3.Nf3 Nxd5', 'Modern Variation', '3.Nf3 Nxd5'],
    ['Scandinavian Defense Closed', 'Closed', null],
    ['Scotch Game 3...d6', null, '3…d6'],
    ['Queens Pawn Opening Accelerated London System 2...Nf6 3.e3', 'Accelerated', '2…Nf6 3.e3'],
    ['Petrovs Defense Steinitz Attack', 'Steinitz Attack', null],
    ['Giuoco Piano Game Four Knights Game', 'Four Knights', null],
    ['Queens Gambit Declined Chigorin Defense 3.e3', 'Chigorin Defense', '3.e3'],
    ['Kings Pawn Opening Leonardis Variation', 'Leonardis Variation', null],
    ['English Opening Reversed Sicilian Closed', 'Reversed Sicilian Closed', null],
    ['Center Game', null, null],
  ])('%s', (name, variation, moves) => {
    const detail = openingDetail(name)
    expect(detail.family).toBe(openingName(name))
    expect(detail.variation).toBe(variation)
    expect(detail.moves).toBe(moves)
  })

  it('handles a missing name', () => {
    expect(openingDetail(null)).toEqual({
      family: 'Unbekannte Eröffnung',
      variation: null,
      moves: null,
    })
  })
})
