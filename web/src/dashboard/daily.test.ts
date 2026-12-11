import { describe, expect, it } from 'vitest'
import type { DailyPlan } from '../api/schema.gen.ts'
import plan from '../../../contracts/fixtures/daily.json'
import { trainingFor, trainingOptions } from '../puzzles/puzzle.ts'
import { dayProgress, nextTask, taskStart, taskText } from './daily.ts'

const daily = plan as DailyPlan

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
