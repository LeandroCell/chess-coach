import { evaluate, type Achievement, type Definition } from '../stats/achievements.ts'
import { chesscomEstimate, themeLabels } from './puzzle.ts'
import type { PuzzleRecord } from './puzzleLog.ts'

// Statistics and achievements from the local puzzle log (puzzleLog.ts).

const day = (iso: string) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Themes that say nothing about the tactic (length, outcome). */
const NOISE = new Set([
  'short',
  'long',
  'veryLong',
  'oneMove',
  'crushing',
  'advantage',
  'equality',
  'middlegame',
  'opening',
  'endgame',
  'master',
  'masterVsMaster',
  'superGM',
  'mate',
])

export interface PuzzleOverview {
  attempted: number
  solved: number
  clean: number
  /** Share solved at the first try without help, 0..100. */
  cleanRate: number
  currentStreak: number
  bestStreak: number
  today: number
  activeDays: number
  /** Chess.com estimate of the average difficulty. */
  avgDifficulty: number | null
  avgSeconds: number | null
  firstDate: string | null
}

/** Runs of clean solves: current (at the end of the log) and longest. */
function streaks(log: readonly PuzzleRecord[]) {
  let run = 0
  let best = 0
  for (const r of log) {
    run = r.clean ? run + 1 : 0
    best = Math.max(best, run)
  }
  return { current: run, best }
}

export function puzzleOverview(log: readonly PuzzleRecord[], now = new Date()): PuzzleOverview {
  const solved = log.filter((r) => r.solved)
  const clean = log.filter((r) => r.clean)
  const s = streaks(log)
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)
  const avgRating = avg(log.map((r) => r.rating))
  return {
    attempted: log.length,
    solved: solved.length,
    clean: clean.length,
    cleanRate: log.length ? (clean.length / log.length) * 100 : 0,
    currentStreak: s.current,
    bestStreak: s.best,
    today: log.filter((r) => day(r.at) === day(now.toISOString())).length,
    activeDays: new Set(log.map((r) => day(r.at))).size,
    avgDifficulty: avgRating === null ? null : chesscomEstimate(avgRating),
    avgSeconds: avg(solved.flatMap((r) => (r.seconds === null ? [] : [r.seconds]))),
    firstDate: log[0]?.at ?? null,
  }
}

/** Own puzzle rating after each puzzle that changed it, oldest first. */
export const ratingSeries = (log: readonly PuzzleRecord[]) =>
  log.filter((r) => r.ratingAfter !== null).map((r) => ({ at: r.at, rating: r.ratingAfter! }))

export interface ThemeRow {
  theme: string
  name: string
  attempts: number
  clean: number
  /** 0..100 */
  rate: number
}

/** Success per tactical theme with at least `min` puzzles, best first. */
export function themeRows(log: readonly PuzzleRecord[], min = 3): ThemeRow[] {
  const by = new Map<string, { attempts: number; clean: number }>()
  for (const r of log)
    for (const t of r.themes) {
      if (NOISE.has(t)) continue
      const x = by.get(t) ?? { attempts: 0, clean: 0 }
      x.attempts++
      if (r.clean) x.clean++
      by.set(t, x)
    }
  return [...by]
    .filter(([, x]) => x.attempts >= min)
    .map(([theme, x]) => ({
      theme,
      name: themeLabels([theme])[0] ?? theme,
      attempts: x.attempts,
      clean: x.clean,
      rate: (x.clean / x.attempts) * 100,
    }))
    .sort((a, b) => b.rate - a.rate || b.attempts - a.attempts)
}

export interface DifficultyRow {
  label: string
  attempts: number
  rate: number
}

/** Success by difficulty relative to the own rating at that time. */
export function difficultyRows(
  log: readonly PuzzleRecord[],
  rating: number | null,
): DifficultyRow[] {
  if (rating === null) return []
  const bands = [
    { label: 'Leichter (−200 und mehr)', test: (d: number) => d <= -200 },
    { label: 'Etwas leichter', test: (d: number) => d > -200 && d < -50 },
    { label: 'Auf deinem Niveau', test: (d: number) => d >= -50 && d <= 50 },
    { label: 'Etwas schwerer', test: (d: number) => d > 50 && d < 200 },
    { label: 'Schwerer (+200 und mehr)', test: (d: number) => d >= 200 },
  ]
  return bands
    .map((b) => {
      const rows = log.filter((r) => b.test(r.rating - rating))
      const clean = rows.filter((r) => r.clean).length
      return {
        label: b.label,
        attempts: rows.length,
        rate: rows.length ? (clean / rows.length) * 100 : 0,
      }
    })
    .filter((b) => b.attempts > 0)
}

const has = (r: PuzzleRecord, ...themes: string[]) => r.themes.some((t) => themes.includes(t))
const perDay = (log: readonly PuzzleRecord[]) => {
  const m = new Map<string, number>()
  for (const r of log) m.set(day(r.at), (m.get(day(r.at)) ?? 0) + 1)
  return [...m.values()]
}

const PUZZLE_ACHIEVEMENTS: Definition<readonly PuzzleRecord[]>[] = [
  {
    id: 'puzzle-solver',
    icon: '🧩',
    title: 'Puzzle-Löser',
    category: 'Puzzles',
    goal: (n) => `Löse ${n} Puzzles`,
    tiers: [10, 50, 200, 500, 1000],
    value: (log) => log.filter((r) => r.solved).length,
  },
  {
    id: 'puzzle-streak',
    icon: '🎯',
    title: 'Volltreffer-Serie',
    category: 'Puzzles',
    goal: (n) => `Löse ${n} Puzzles in Folge ohne Hilfe`,
    tiers: [5, 10, 20, 35, 50],
    value: (log) => streaks(log).best,
  },
  {
    id: 'puzzle-clean',
    icon: '🧠',
    title: 'Ganz allein',
    category: 'Puzzles',
    goal: (n) => `Löse ${n} Puzzles ohne Hinweis und ohne Fehlversuch`,
    tiers: [10, 50, 150, 400],
    value: (log) => log.filter((r) => r.clean).length,
  },
  {
    id: 'puzzle-themes',
    icon: '🗺️',
    title: 'Motiv-Sammler',
    category: 'Puzzles',
    goal: (n) => `Löse Puzzles zu ${n} verschiedenen Motiven`,
    tiers: [5, 10, 20, 30],
    value: (log) =>
      new Set(log.filter((r) => r.solved).flatMap((r) => r.themes.filter((t) => !NOISE.has(t))))
        .size,
  },
  {
    id: 'puzzle-forks',
    icon: '🍴',
    title: 'Gabelstapler',
    category: 'Puzzles',
    goal: (n) => `Löse ${n} Gabel-Puzzles ohne Hilfe`,
    tiers: [5, 25, 75],
    value: (log) => log.filter((r) => r.clean && has(r, 'fork')).length,
  },
  {
    id: 'puzzle-mates',
    icon: '👑',
    title: 'Mattkünstler',
    category: 'Puzzles',
    goal: (n) => `Löse ${n} Mate-Puzzles ohne Hilfe`,
    tiers: [10, 50, 150],
    value: (log) =>
      log.filter(
        (r) =>
          r.clean &&
          has(
            r,
            'mate',
            'mateIn1',
            'mateIn2',
            'mateIn3',
            'mateIn4',
            'backRankMate',
            'smotheredMate',
          ),
      ).length,
  },
  {
    id: 'puzzle-own',
    icon: '🔁',
    title: 'Aus Fehlern lernen',
    category: 'Puzzles',
    goal: (n) => `Löse ${n} Stellungen aus deinen eigenen Partien`,
    tiers: [5, 25, 100],
    value: (log) => log.filter((r) => r.solved && r.source === 'own-game').length,
  },
  {
    id: 'puzzle-climb',
    icon: '📈',
    title: 'Gipfelstürmer',
    category: 'Puzzles',
    goal: (n) => `Steig ${n} Punkte über dein erstes Puzzle-Rating`,
    tiers: [25, 100, 200, 400],
    value: (log) => {
      const s = ratingSeries(log)
      if (s.length === 0) return 0
      // On the Chess.com scale, like every rating the user sees.
      const best = Math.max(...s.map((p) => chesscomEstimate(p.rating)))
      return Math.max(0, best - chesscomEstimate(s[0].rating))
    },
  },
  {
    id: 'puzzle-hard',
    icon: '🏋️',
    title: 'Schwergewicht',
    category: 'Puzzles',
    goal: (n) => `Löse ${n}× ein Puzzle, das 200 Punkte über deinem Rating liegt`,
    tiers: [1, 5, 20],
    value: (log) => {
      let rating: number | null = null
      let count = 0
      for (const r of log) {
        if (rating !== null && r.clean && r.rating >= rating + 200) count++
        if (r.ratingAfter !== null) rating = r.ratingAfter
      }
      return count
    },
  },
  {
    id: 'puzzle-days',
    icon: '📅',
    title: 'Täglich dran',
    category: 'Puzzles',
    goal: (n) => `Mach an ${n} Tagen mindestens 10 Puzzles`,
    tiers: [1, 7, 30, 100],
    value: (log) => perDay(log).filter((n) => n >= 10).length,
  },
  {
    id: 'puzzle-marathon',
    icon: '🌙',
    title: 'Puzzle-Nacht',
    category: 'Geheim',
    secret: true,
    goal: (n) => `Mach ${n} Puzzles an einem Tag`,
    tiers: [50, 100],
    value: (log) => Math.max(0, ...perDay(log)),
  },
]

export const puzzleAchievements = (log: readonly PuzzleRecord[]): Achievement[] =>
  evaluate(PUZZLE_ACHIEVEMENTS, log)
