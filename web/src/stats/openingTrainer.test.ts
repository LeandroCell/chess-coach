import { describe, expect, it } from 'vitest'
import { catalogFamilies, catalogFor, openingCatalog } from './openingCatalog.ts'
import { explainOpeningMove, openingMoveIdea } from './openingMoves.ts'
import { judgeWrong, lineSteps, pawnsFor, sameMove, sideAt } from './openingTrainer.ts'

describe('opening catalog', () => {
  const all = openingCatalog()

  it('knows many openings and variations, every line legal', () => {
    expect(all.length).toBeGreaterThan(80)
    expect(catalogFamilies().length).toBeGreaterThan(30)
    for (const c of all) expect(() => lineSteps(c.line)).not.toThrow()
  })

  it('finds the line for a row of the opening table', () => {
    expect(catalogFor("Queen's Pawn Opening", null)?.line[0]).toBe('d4')
    expect(catalogFor('Unknown Opening', null)).toBeNull()
  })
})

describe('opening trainer', () => {
  it('tracks the side to move and compares moves', () => {
    expect(sideAt(0)).toBe('white')
    expect(sideAt(3)).toBe('black')
    expect(sameMove('Bb5+', 'Bb5')).toBe(true)
    expect(sameMove('Nf3', 'Nc3')).toBe(false)
  })

  it('judges a wrong move by the engine values', () => {
    expect(pawnsFor({ cp: 120 }, 'black')).toBe(-1.2)
    expect(pawnsFor({ mate: 3 }, 'white')).toBe(100)
    const theory = { cp: 40 }
    expect(judgeWrong({ cp: 30 }, theory, 'white').verdict).toBe('similar')
    expect(judgeWrong({ cp: -20 }, theory, 'white').verdict).toBe('worse')
    expect(judgeWrong({ cp: -200 }, theory, 'white').verdict).toBe('bad')
  })

  it('describes the idea without naming the target square', () => {
    const steps = lineSteps(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'])
    const idea = openingMoveIdea(steps[2].fen, 'Nf3')
    expect(idea).toMatch(/Entwicklungszug: den Springer/)
    expect(idea).not.toMatch(/f3/)
    expect(openingMoveIdea(steps[4].fen, 'Bb5')).toMatch(/Fesselung|Angriff|Entwicklungszug/)
    expect(openingMoveIdea(steps[0].fen, 'e4')).toMatch(/Zentrum/)
    expect(explainOpeningMove(steps[2].fen, 'Nf3')).toMatch(/f3/)
  })
})
