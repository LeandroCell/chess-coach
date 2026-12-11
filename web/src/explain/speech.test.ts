import { describe, expect, it } from 'vitest'
import { gainFor } from './speech.ts'
describe('voice volume', () => {
  it('lifts a quiet recording to full scale at volume 1', () => {
    expect(gainFor(0.25, 1)).toBeCloseTo(3.8)
  })
  it('scales with the chosen volume and is silent at 0', () => {
    expect(gainFor(0.5, 2)).toBeCloseTo(3.8)
    expect(gainFor(0.5, 0)).toBe(0)
  })
  it('does not blow up near-silent input', () => {
    expect(gainFor(0, 1)).toBeCloseTo(19)
  })
})
