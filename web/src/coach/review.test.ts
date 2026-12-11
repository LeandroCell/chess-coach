import { describe, expect, it } from 'vitest'
import { LESSONS } from '../explain/explain.ts'
import { moveLabel, pickForReview, reviewSummary, type CoachMistake } from './review.ts'

const m = (ply: number, kind: CoachMistake['kind']): CoachMistake => ({
  ply,
  kind,
  fenBefore: '',
  played: '',
  playedUci: '',
  best: '',
  bestUci: '',
  evalPlayed: {},
})

describe('review', () => {
  it('picks the worst mistakes and keeps game order', () => {
    const list = [m(1, 'inaccuracy'), m(3, 'blunder'), m(5, 'mistake'), m(7, 'blunder')]
    expect(pickForReview(list, 3).map((x) => x.ply)).toEqual([3, 5, 7])
  })

  it('labels moves by ply', () => {
    expect(moveLabel(1, 'e4')).toBe('1.e4')
    expect(moveLabel(4, 'Nf6')).toBe('2…Nf6')
  })

  it('summarises counts and the recurring pattern', () => {
    const all = [m(3, 'blunder'), m(5, 'blunder'), m(7, 'inaccuracy')]
    const items = all.map((x) => ({ ...x, text: null, lesson: LESSONS.hangingPiece }))
    const text = reviewSummary(all, items)
    expect(text).toContain('2 Blunder, 1 Ungenauigkeit')
    expect(text).toContain('Figur eingestellt, 3-mal')
    expect(reviewSummary([], [])).toContain('kein einziger Fehler')
  })
})
