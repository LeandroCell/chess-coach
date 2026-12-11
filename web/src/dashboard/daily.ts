import type { DailyPlan, DailyTask } from '../api/schema.gen.ts'
import type { PuzzleStart } from '../puzzles/puzzle.ts'
import { motifName } from '../stats/records.ts'

/** Title and one line on why, for a task of the daily plan. */
export function taskText(task: DailyTask): { title: string; why: string } {
  switch (task.kind) {
    case 'review':
      return {
        title: 'Eigene Fehler wiederholen',
        why: 'Stellungen aus deinen Partien, die heute wieder fällig sind.',
      }
    case 'motif': {
      const name = task.theme ? motifName(task.theme) : 'Motiv'
      return {
        title: `Motiv: ${name}`,
        why: `${name} übersiehst du in deinen Partien am häufigsten.`,
      }
    }
    case 'puzzles':
      return { title: 'Gemischte Puzzles', why: 'Bewertete Aufgaben nahe deinem Puzzle-Rating.' }
  }
}

/** Where the puzzle page starts for this task. */
export const taskStart = (task: DailyTask): PuzzleStart => ({
  source: task.source,
  theme: task.theme,
})

export const taskDone = (task: DailyTask) => task.done >= task.target

/** Overall progress of the day: finished puzzles of all tasks, 0..1. */
export function dayProgress(plan: DailyPlan): { done: number; target: number; share: number } {
  const target = plan.tasks.reduce((sum, t) => sum + t.target, 0)
  const done = plan.tasks.reduce((sum, t) => sum + Math.min(t.done, t.target), 0)
  return { done, target, share: target === 0 ? 1 : done / target }
}

/** The first task that is not finished yet, null when the day is done. */
export const nextTask = (plan: DailyPlan): DailyTask | null =>
  plan.tasks.find((t) => !taskDone(t)) ?? null

/** Colour of each task kind, shared by the ring and the task rows. */
export const TASK_COLOR: Record<DailyTask['kind'], string> = {
  review: 'var(--accent)',
  motif: 'var(--q-great)',
  puzzles: 'var(--q-brilliant)',
}
