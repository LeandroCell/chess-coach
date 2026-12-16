import { describe, expect, it } from 'vitest'
import { BOTS, botFor } from './bots.ts'
import { ELO_MAX } from './coach.ts'

describe('bots', () => {
  it('has one bot per 100 Elo from 100 to 3000, plus full strength', () => {
    const steps = Array.from({ length: 30 }, (_, i) => (i + 1) * 100)
    expect(BOTS.map((b) => b.elo)).toEqual([...steps, ELO_MAX])
  })

  it('gives every bot its own name, face and story', () => {
    expect(new Set(BOTS.map((b) => b.name)).size).toBe(BOTS.length)
    for (const b of BOTS) {
      expect(b.face).not.toBe('')
      expect(b.story.length).toBeGreaterThan(40)
      expect(b.greeting).not.toBe('')
    }
  })

  it('snaps old stored strengths to the nearest bot', () => {
    expect(botFor(800).name).toBe('Macy')
    expect(botFor(400).elo).toBe(400)
    expect(botFor(1250).elo).toBe(1200)
    expect(botFor(3150).elo).toBe(3200)
    expect(botFor(5000).elo).toBe(ELO_MAX)
  })
})
