import { describe, expect, it } from 'vitest'
import type { PlayerProfile } from '../api/schema.gen.ts'
import fixture from '../../../contracts/fixtures/profile.json'
import {
  accuracyBand,
  accuracyGrade,
  linearTrend,
  accuracySplits,
  accuracyTrend,
  extremes,
  focusList,
  motifRows,
  movingAverage,
  openingRows,
  phaseRows,
  timeTroubleSummary,
  weakestPhase,
} from './insights.ts'

const profile = fixture as PlayerProfile

describe('profile insights', () => {
  it('fits a trend line and bands accuracies', () => {
    expect(linearTrend([50, 52, 54, 56])).toEqual({ slope: 2, intercept: 50, per10: 20 })
    expect(linearTrend([60, 60])).toBeNull()
    expect(linearTrend([70, 50, 70, 50, 70])?.slope).toBeCloseTo(0)
    expect([80, 60, 30].map(accuracyBand)).toEqual(['good', 'ok', 'weak'])
  })

  it('grades accuracy and smooths the curve', () => {
    expect(accuracyGrade(61)).toBe('Ausbaufähig')
    expect(accuracyGrade(80)).toBe('Stark')
    expect(movingAverage([10, 20, 30, 40], 2)).toEqual([10, 15, 25, 35])
  })

  it('splits accuracy by colour and time class, finds best and worst', () => {
    const splits = accuracySplits(profile.accuracyHistory)
    expect(splits.map((s) => s.label)).toEqual(['Als Weiß', 'Als Schwarz', 'Blitz', 'Rapid'])
    expect(splits[0].accuracy).toBeCloseTo((79.8 + 64.8) / 2)
    expect(extremes(profile.accuracyHistory)?.best.accuracy).toBe(79.8)
    expect(extremes(profile.accuracyHistory)?.worst.accuracy).toBe(64.8)
    expect(accuracyTrend(profile.accuracyHistory)?.recent).toBeCloseTo((64.8 + 78.2) / 2)
  })

  it('counts errors per 10 moves and picks the costliest phase', () => {
    const rows = phaseRows(profile)
    expect(rows[1].errors).toBeCloseTo((10 / 61) * 10)
    expect(weakestPhase(rows)?.phase).toBe('endgame')
  })

  it('ranks motifs with their share', () => {
    const rows = motifRows(profile)
    expect(rows[0]).toMatchObject({ motif: 'fork', name: 'Gabel', missed: 4 })
    expect(rows[0].share).toBeCloseTo(4 / 9)
  })

  it('judges time trouble', () => {
    const t = { moves: 20, errors: 8, movesOtherwise: 180, errorsOtherwise: 18, gamesLostOnTime: 2 }
    const s = timeTroubleSummary({ ...profile, timeTrouble: t })
    expect(s).toMatchObject({ trouble: 40, otherwise: 10, shareOfMoves: 10, verdict: 'worse' })
  })

  it('groups openings by family and colour', () => {
    const op = (name: string, wins: number, losses: number, acc: number) => ({
      opening: { eco: null, name, family: null, variation: null, line: [] },
      color: 'white' as const,
      games: wins + losses,
      wins,
      draws: 0,
      losses,
      averageAccuracy: acc,
    })
    const rows = openingRows({
      ...profile,
      openings: [
        op("Queen's Pawn Opening Zukertort Variation", 1, 0, 80),
        op("Queen's Pawn Opening Chigorin Variation", 0, 1, 60),
        op('Italian Game', 1, 0, 70),
      ],
    })
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      name: "Queen's Pawn Opening",
      games: 2,
      score: 50,
      accuracy: 70,
    })
  })

  it('scores openings and suggests up to three focus points', () => {
    const rows = openingRows(profile, 1)
    expect(rows.length).toBeGreaterThan(0)
    expect(rows[0].score).toBeGreaterThanOrEqual(rows.at(-1)!.score)
    const focus = focusList(profile)
    expect(focus.map((f) => f.id)).toEqual(['motif', 'phase', 'time'])
    expect(focus[0].action.start).toEqual({ source: 'lichess', theme: 'fork' })
  })
})
