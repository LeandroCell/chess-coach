import { describe, expect, it } from 'vitest'
import { pickerLayout } from './promotion.ts'

describe('promotion picker layout', () => {
  it('stacks downward from the top edge for white promoting on the 8th rank', () => {
    expect(pickerLayout('e8', 'white')).toEqual({ column: 4, rows: [0, 1, 2, 3] })
  })

  it('stacks upward from the bottom for black seen from white', () => {
    expect(pickerLayout('a1', 'white')).toEqual({ column: 0, rows: [7, 6, 5, 4] })
  })

  it('mirrors files and ranks for the black orientation', () => {
    expect(pickerLayout('a1', 'black')).toEqual({ column: 7, rows: [0, 1, 2, 3] })
    expect(pickerLayout('h8', 'black')).toEqual({ column: 0, rows: [7, 6, 5, 4] })
  })
})
