import { describe, expect, it } from 'vitest'
import {
  bestMoveChance,
  classifyMove,
  coachSays,
  pickBotMove,
  ROASTS,
  strengthLabel,
} from './coach.ts'

describe('strengthLabel', () => {
  it.each([
    [100, 'Anfänger'],
    [800, 'Einsteiger'],
    [1200, 'Mittelstufe'],
    [2000, 'Experte'],
    [3000, 'Großmeister'],
  ])('%i -> %s', (elo, label) => expect(strengthLabel(elo)).toBe(label))
})

describe('bestMoveChance', () => {
  it('grows with the Elo and interpolates between points', () => {
    expect(bestMoveChance(100)).toBeCloseTo(0.1)
    expect(bestMoveChance(600)).toBeCloseTo(0.4)
    expect(bestMoveChance(2400)).toBe(1)
    expect(bestMoveChance(3000)).toBe(1)
    expect(bestMoveChance(50)).toBeCloseTo(0.1)
  })
})

describe('pickBotMove', () => {
  const legal = ['e2e4', 'd2d4', 'g1f3']

  it('plays the best move when the dice say so', () => {
    expect(pickBotMove(legal, 'g1f3', 2400, () => 0.99)).toBe('g1f3')
  })

  it('otherwise plays another legal move', () => {
    expect(pickBotMove(legal, 'g1f3', 100, () => 0.5)).toBe('d2d4')
  })

  it('without a best move it still plays something legal', () => {
    expect(legal).toContain(pickBotMove(legal, null, 1500, () => 0.2))
  })

  it('plays the only legal move', () => {
    expect(pickBotMove(['e1f1'], 'e1f1', 100, () => 0.99)).toBe('e1f1')
  })
})

describe('classifyMove', () => {
  it('uses the thresholds from docs/analysis-notes.md, from the mover’s side', () => {
    expect(classifyMove(60, 57, 'white')).toBeNull()
    expect(classifyMove(60, 55, 'white')).toBe('inaccuracy')
    expect(classifyMove(60, 50, 'white')).toBe('mistake')
    expect(classifyMove(60, 45, 'white')).toBe('blunder')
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
    expect(text).toContain('Ba6 ist ein Patzer, Nf3 hätte gehalten.')
  })
})
