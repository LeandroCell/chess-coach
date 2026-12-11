import type { DailyPlan, DailyTask, PlayerProfile } from '../api/schema.gen.ts'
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

export type PhaseId = keyof PlayerProfile['phases']

export const PHASE_NAMES: Record<PhaseId, string> = {
  opening: 'Eröffnung',
  middlegame: 'Mittelspiel',
  endgame: 'Endspiel',
}

/** Errors (inaccuracies, mistakes, blunders) per 10 own moves in each phase. */
export function phaseErrors(profile: PlayerProfile): { phase: PhaseId; per10: number | null }[] {
  return (Object.keys(PHASE_NAMES) as PhaseId[]).map((phase) => {
    const s = profile.phases[phase]
    const errors = s.inaccuracies + s.mistakes + s.blunders
    return { phase, per10: s.moves === 0 ? null : (errors / s.moves) * 10 }
  })
}

/** The phase with the most errors per move, if any phase has moves. */
export function weakestPhase(profile: PlayerProfile): PhaseId | null {
  let worst: { phase: PhaseId; per10: number } | null = null
  for (const p of phaseErrors(profile))
    if (p.per10 !== null && (!worst || p.per10 > worst.per10))
      worst = { phase: p.phase, per10: p.per10 }
  return worst?.phase ?? null
}

/**
 * Accuracy of the last `n` analysed games against the `n` before them.
 * null without enough games for both windows.
 */
export function accuracyTrend(
  profile: PlayerProfile,
  n = 10,
): { recent: number; before: number; change: number } | null {
  const points = profile.accuracyHistory.map((p) => p.accuracy)
  if (points.length < 2 * Math.min(n, 3)) return null
  const size = Math.min(n, Math.floor(points.length / 2))
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
  const recent = avg(points.slice(-size))
  const before = avg(points.slice(-2 * size, -size))
  return { recent, before, change: recent - before }
}

/** Share of own moves in time trouble that were errors, against moves otherwise (percent). */
export function timeTroubleRates(
  profile: PlayerProfile,
): { trouble: number; otherwise: number } | null {
  const t = profile.timeTrouble
  if (t.moves === 0 || t.movesOtherwise === 0) return null
  return {
    trouble: (t.errors / t.moves) * 100,
    otherwise: (t.errorsOtherwise / t.movesOtherwise) * 100,
  }
}
