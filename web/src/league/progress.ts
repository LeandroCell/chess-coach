/**
 * Progress in the puzzle leagues: pure functions over one object that is kept in this
 * browser (localStorage). The puzzle rating is separate and stays in the backend.
 */
import { DUEL_GOAL, duelLeague, DUELS, DUELS_PER_LEAGUE } from './arena.ts'
import { LEAGUES, PUZZLES_PER_STATION, STATIONS_PER_LEAGUE, leagueForRating } from './leagues.ts'
import { dayId, myPlace, standings, weekEnd, weekId } from './weekly.ts'

export interface StationProgress {
  /** Solved puzzles of the current run, 0..9; back to 0 once the station is finished. */
  solved: number
  /** Mistakes in the current run (wrong moves and hints). */
  misses: number
  /** Best result so far; 0 = never finished. */
  stars: number
  /** The boss was beaten by K.O.: at once and fast. */
  crown: boolean
}

export interface Cup {
  /** Monday of the week. */
  week: string
  league: number
  place: 1 | 2 | 3
}

export interface Progress {
  /** True once the starting league was set from the puzzle rating. */
  placed: boolean
  /** Highest open league. */
  unlocked: number
  /** [league][station] */
  stations: StationProgress[][]
  /** Clean puzzles in a row, and the longest such run. */
  run: number
  bestRun: number
  points: number
  week: { id: string; league: number; points: number }
  cups: Cup[]
  /** Bots beaten in a duel, as indices of BOTS. */
  duels: number[]
  /** Best puzzle storm. */
  storm: number
  days: { last: string; count: number; best: number }
}

/** Points for a puzzle of a station that was finished before. */
export const REPEAT_POINTS = 3
/** At most this many mistakes in a station for two stars; three need a clean one. */
export const TWO_STARS = PUZZLES_PER_STATION

/** Seconds for a K.O. against the boss of a league. */
export const koSeconds = (league: number) => 40 + 5 * league
export const KO_POINTS = 10

export const starsFor = (misses: number) => (misses === 0 ? 3 : misses <= TWO_STARS ? 2 : 1)

export function newProgress(now: Date): Progress {
  return {
    placed: false,
    unlocked: 0,
    stations: LEAGUES.map(() =>
      Array.from({ length: STATIONS_PER_LEAGUE }, () => ({
        solved: 0,
        misses: 0,
        stars: 0,
        crown: false,
      })),
    ),
    run: 0,
    bestRun: 0,
    points: 0,
    week: { id: weekId(now), league: 0, points: 0 },
    cups: [],
    duels: [],
    storm: 0,
    days: { last: '', count: 0, best: 0 },
  }
}

/** First visit: open the league that fits the puzzle rating, and all below it. */
export function place(p: Progress, rating: number): Progress {
  if (p.placed) return p
  const unlocked = Math.max(p.unlocked, leagueForRating(rating))
  return { ...p, placed: true, unlocked, week: { ...p.week, league: unlocked } }
}

/** The station to play next; null once the whole league is finished. */
export function currentStation(p: Progress, league: number): number | null {
  const i = p.stations[league].findIndex((s) => s.stars === 0)
  return i < 0 ? null : i
}

/** Stations open one after the other; finished ones can be played again for more stars. */
export function isOpen(p: Progress, league: number, station: number): boolean {
  if (league > p.unlocked) return false
  return p.stations[league][station].stars > 0 || currentStation(p, league) === station
}

export const leagueDone = (p: Progress, league: number) => currentStation(p, league) === null

export const leagueStars = (p: Progress, league: number) =>
  p.stations[league].reduce((sum, s) => sum + s.stars, 0)

/** Enemies beaten in a league, 0..70 (a finished station counts in full). */
export const leagueSolved = (p: Progress, league: number) =>
  p.stations[league].reduce((sum, s) => sum + (s.stars ? PUZZLES_PER_STATION : s.solved), 0)

/**
 * Closes the past week if a new one has begun: a place among the first three gives a cup.
 * The new week is played in the highest open league.
 */
export function rollWeek(p: Progress, now: Date): Progress {
  const id = weekId(now)
  if (p.week.id === id) return p
  const { id: week, league, points } = p.week
  const rank = points > 0 ? myPlace(standings(week, league, points, weekEnd(week))) : 0
  const cups = rank >= 1 && rank <= 3 ? [...p.cups, { week, league, place: rank as 1 }] : p.cups
  return { ...p, cups, week: { id, league: p.unlocked, points: 0 } }
}

function countDay(days: Progress['days'], now: Date): Progress['days'] {
  const today = dayId(now)
  if (days.last === today) return days
  const yesterday = dayId(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))
  const count = days.last === yesterday ? days.count + 1 : 1
  return { last: today, count, best: Math.max(days.best, count) }
}

/** Days in a row with a solved puzzle; a missed day ends it. */
export function dayStreak(p: Progress, now: Date): number {
  const yesterday = dayId(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))
  return p.days.last === dayId(now) || p.days.last === yesterday ? p.days.count : 0
}

const withStation = (p: Progress, league: number, station: number, next: StationProgress) =>
  p.stations.map((list, l) =>
    l === league ? list.map((s, i) => (i === station ? next : s)) : list,
  )

/** A wrong move or a hint. */
export function miss(p: Progress, league: number, station: number): Progress {
  const s = p.stations[league][station]
  return {
    ...p,
    run: 0,
    stations: withStation(p, league, station, { ...s, misses: s.misses + 1 }),
  }
}

export interface Solved {
  progress: Progress
  points: number
  /** The boss fell by K.O. */
  ko: boolean
  /** Stars of this run if it finished the station, else null. */
  stars: number | null
  /** True if this finished the league for the first time. */
  leagueDone: boolean
}

/** A puzzle was solved; `clean` = without a mistake. */
export function solve(
  before: Progress,
  league: number,
  station: number,
  clean: boolean,
  now: Date,
  /** Time for this puzzle; only matters for the K.O. against a boss. */
  seconds = Infinity,
): Solved {
  const p = rollWeek(before, now)
  const s = p.stations[league][station]
  const repeat = s.stars > 0
  const run = clean ? p.run + 1 : 0
  const boss = s.solved === PUZZLES_PER_STATION - 1
  const full = (10 + 2 * league) * (boss ? 2 : 1)
  const ko = boss && clean && seconds <= koSeconds(league)
  const base = repeat
    ? REPEAT_POINTS
    : clean
      ? full + Math.min(10, Math.max(0, run - 1))
      : Math.round(full / 2)
  const points = base + (ko && !s.crown ? KO_POINTS : 0)
  const stars = boss ? starsFor(s.misses) : null
  const stations = withStation(
    p,
    league,
    station,
    stars === null
      ? { ...s, solved: s.solved + 1 }
      : { solved: 0, misses: 0, stars: Math.max(s.stars, stars), crown: s.crown || ko },
  )
  const after = { ...p, stations }
  const finished = !repeat && leagueDone(after, league)
  return {
    points,
    ko,
    stars,
    leagueDone: finished,
    progress: {
      ...after,
      unlocked: finished
        ? Math.max(p.unlocked, Math.min(LEAGUES.length - 1, league + 1))
        : p.unlocked,
      run,
      bestRun: Math.max(p.bestRun, run),
      ...earned(p, points, now),
    },
  }
}

const earned = (p: Progress, points: number, now: Date) => ({
  points: p.points + points,
  week: { ...p.week, points: p.week.points + points },
  days: countDay(p.days, now),
})

export const crowns = (p: Progress) => p.stations.flat().filter((s) => s.crown).length

// --- duel and storm ---

/** The strongest bot that may be challenged: the first one of the league, then one by one. */
export const nextDuel = (p: Progress) =>
  Math.min(DUELS - 1, Math.max(p.unlocked * DUELS_PER_LEAGUE, Math.max(-1, ...p.duels) + 1))

/** Points for a duel: solved puzzles, plus a prize for a win (bigger the first time). */
export function finishDuel(before: Progress, duel: number, solved: number, now: Date) {
  const p = rollWeek(before, now)
  const won = solved >= DUEL_GOAL
  const first = won && !p.duels.includes(duel)
  const points = solved + (first ? 30 + 10 * duelLeague(duel) : won ? 10 : 0)
  const duels = first ? [...p.duels, duel] : p.duels
  return { points, progress: { ...p, duels, ...earned(p, points, now) } }
}

export function finishStorm(before: Progress, score: number, now: Date) {
  const p = rollWeek(before, now)
  if (score === 0) return { points: 0, record: false, progress: p }
  const points = 2 * score
  return {
    points,
    record: score > p.storm,
    progress: { ...p, storm: Math.max(p.storm, score), ...earned(p, points, now) },
  }
}

// --- storage ---

const KEY = 'chess-coach.league.v1'

const count = (x: unknown, max = Number.MAX_SAFE_INTEGER) =>
  typeof x === 'number' && Number.isInteger(x) && x >= 0 ? Math.min(x, max) : 0
const object = (x: unknown) => (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
const isDay = (x: unknown): x is string => typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x)

/** Reads stored JSON; missing or broken parts fall back to a fresh start. */
export function parseProgress(raw: string | null, now: Date): Progress {
  const fresh = newProgress(now)
  if (!raw) return fresh
  let data: Record<string, unknown>
  try {
    data = object(JSON.parse(raw))
  } catch {
    return fresh
  }
  const last = LEAGUES.length - 1
  const lists = Array.isArray(data.stations) ? data.stations : []
  const week = object(data.week)
  const days = object(data.days)
  return {
    placed: data.placed === true,
    unlocked: count(data.unlocked, last),
    stations: fresh.stations.map((list, l) =>
      list.map((_, i) => {
        const s = object(Array.isArray(lists[l]) ? lists[l][i] : null)
        return {
          solved: count(s.solved, PUZZLES_PER_STATION - 1),
          misses: count(s.misses),
          stars: count(s.stars, 3),
          crown: s.crown === true,
        }
      }),
    ),
    run: count(data.run),
    bestRun: count(data.bestRun),
    points: count(data.points),
    week: isDay(week.id)
      ? { id: week.id, league: count(week.league, last), points: count(week.points) }
      : fresh.week,
    cups: (Array.isArray(data.cups) ? data.cups : [])
      .map(object)
      .flatMap((c) =>
        isDay(c.week) && (c.place === 1 || c.place === 2 || c.place === 3)
          ? [{ week: c.week, league: count(c.league, last), place: c.place }]
          : [],
      ),
    duels: (Array.isArray(data.duels) ? data.duels : []).filter(
      (d, i, all) => Number.isInteger(d) && d >= 0 && d < DUELS && all.indexOf(d) === i,
    ),
    storm: count(data.storm),
    days: {
      last: isDay(days.last) ? days.last : '',
      count: count(days.count),
      best: count(days.best),
    },
  }
}

export function loadProgress(now: Date): Progress {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(KEY)
  } catch {
    // storage blocked: start fresh
  }
  return rollWeek(parseProgress(raw, now), now)
}

export function saveProgress(p: Progress): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p))
  } catch {
    // storage full or blocked: progress lasts until the page is closed
  }
}
