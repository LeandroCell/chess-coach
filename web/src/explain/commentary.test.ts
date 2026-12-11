import { describe, expect, it } from 'vitest'
import { COMMENTARY } from './commentary.ts'

describe('COMMENTARY', () => {
  it('speaks as an outside commentator, never as the opponent', () => {
    for (const line of Object.values(COMMENTARY).flat()) {
      expect(line).not.toMatch(/\b(danke|ich bin dran|für mich|gegen mich|mein Zug)\b/i)
    }
  })
})
