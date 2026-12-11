import { describe, expect, it } from 'vitest'
import type { DailyPlan, PlayerProfile } from '../api/schema.gen.ts'
import plan from '../../../contracts/fixtures/daily.json'
import profileFixture from '../../../contracts/fixtures/profile.json'
import { trainingFor, trainingOptions } from '../puzzles/puzzle.ts'
import {
  accuracyTrend,
  dayProgress,
  nextTask,
  phaseErrors,
  taskStart,
  taskText,
  timeTroubleRates,
  weakestPhase,
} from './daily.ts'

const daily = plan as DailyPlan
const profile = profileFixture as PlayerProfile

describe('daily plan', () => {
  it('names each task', () => {
    expect(daily.tasks.map((t) => taskText(t).title)).toEqual([
      'Eigene Fehler wiederholen',
      'Motiv: Gabel',
      'Gemischte Puzzles',
    ])
  })

  it('sums the progress of the day and finds the next open task', () => {
    expect(dayProgress(daily)).toEqual({ done: 8, target: 20, share: 0.4 })
    expect(nextTask(daily)?.kind).toBe('review')
    const finished = { ...daily, tasks: daily.tasks.map((t) => ({ ...t, done: t.target })) }
    expect(nextTask(finished)).toBeNull()
    expect(dayProgress(finished).share).toBe(1)
  })

  it('opens the matching puzzle training', () => {
    expect(daily.tasks.map((t) => trainingFor(taskStart(t)))).toEqual(['own', 'fork', 'mixed'])
  })

  it('adds a training button for a motif without one', () => {
    const start = { source: 'lichess' as const, theme: 'skewer' }
    const options = trainingOptions(start)
    expect(options.at(-1)).toMatchObject({ id: 'theme:skewer', theme: 'skewer' })
    expect(trainingFor(start, options)).toBe('theme:skewer')
  })
})

describe('profile summary', () => {
  it('computes errors per phase and the weakest phase', () => {
    const errors = phaseErrors(profile)
    expect(errors).toHaveLength(3)
    const worst = weakestPhase(profile)
    const max = Math.max(...errors.map((e) => e.per10 ?? -1))
    expect(errors.find((e) => e.phase === worst)?.per10).toBe(max)
  })

  it('compares recent accuracy with the games before', () => {
    const history = [60, 62, 64, 70, 72, 74].map((accuracy, i) => ({
      ...profile.accuracyHistory[0],
      gameId: String(i),
      accuracy,
    }))
    expect(accuracyTrend({ ...profile, accuracyHistory: history }, 3)).toEqual({
      recent: 72,
      before: 62,
      change: 10,
    })
    expect(accuracyTrend({ ...profile, accuracyHistory: history.slice(0, 2) })).toBeNull()
  })

  it('compares errors in time trouble with the rest', () => {
    const t = { moves: 20, errors: 5, movesOtherwise: 200, errorsOtherwise: 10, gamesLostOnTime: 1 }
    expect(timeTroubleRates({ ...profile, timeTrouble: t })).toEqual({ trouble: 25, otherwise: 5 })
    expect(timeTroubleRates({ ...profile, timeTrouble: { ...t, moves: 0 } })).toBeNull()
  })
})
