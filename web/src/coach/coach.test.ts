import { describe, expect, it } from 'vitest'
import { classifyMove, coachEloFor, coachSays, ROASTS, strengthLabel } from './coach.ts'

describe('strengthLabel', () => {
  it.each([
    [100, 'Anfänger'],
    [800, 'Einsteiger'],
    [1200, 'Mittelstufe'],
    [2000, 'Experte'],
    [3000, 'Großmeister'],
    [3200, 'Volle Stärke'],
  ])('%i -> %s', (elo, label) => expect(strengthLabel(elo)).toBe(label))
})

describe('classifyMove', () => {
  it('uses Chess.com thresholds (5 / 10 / 20), from the mover’s side', () => {
    expect(classifyMove(60, 57, 'white')).toBeNull()
    expect(classifyMove(60, 55, 'white')).toBe('inaccuracy')
    expect(classifyMove(60, 50, 'white')).toBe('mistake')
    expect(classifyMove(60, 45, 'white')).toBe('mistake')
    expect(classifyMove(60, 40, 'white')).toBe('blunder')
    expect(classifyMove(40, 60, 'black')).toBe('blunder')
    expect(classifyMove(60, 40, 'black')).toBeNull()
  })
})

describe('coachSays', () => {
  it('names the move and the better one', () => {
    expect(coachSays.mistake('blunder', 'Qh5', 'Nf3')).toContain('Nf3')
    expect(coachSays.hintPiece('n', 'g1', () => 0)).toBe(
      'Na gut, ich helf dir. Schau dir mal deinen Springer auf g1 an.',
    )
  })
})

describe('roasts', () => {
  it('every severity has several lines and the verdict names both moves', () => {
    for (const lines of Object.values(ROASTS)) expect(lines.length).toBeGreaterThan(3)
    const text = coachSays.mistake('blunder', 'Ba6', 'Nf3', () => 0)
    expect(text.startsWith(ROASTS.blunder[0])).toBe(true)
    expect(text).toContain('Ba6 ist ein Blunder, Nf3 hätte gehalten.')
  })
})

describe('coachEloFor', () => {
  it('plays 100 above your rating, rounded to 50', () => {
    expect(coachEloFor(324)).toBe(400)
    expect(coachEloFor(1480)).toBe(1600)
  })
  it('stays between 100 and 3000, 400 without a rating', () => {
    expect(coachEloFor(2990)).toBe(3000)
    expect(coachEloFor(null)).toBe(400)
  })
})
