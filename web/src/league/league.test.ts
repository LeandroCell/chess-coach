import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { LEAGUES, PUZZLES_PER_STATION, STATIONS_PER_LEAGUE, leagueForRating } from './leagues.ts'
import {
  currentStation,
  dayStreak,
  isOpen,
  leagueSolved,
  miss,
  newProgress,
  parseProgress,
  place,
  rollWeek,
  solve,
  starsFor,
  type Progress,
} from './progress.ts'
import { loadLeaguePuzzles } from './puzzles.ts'
import { daysLeft, myPlace, standings, weekEnd, weekId } from './weekly.ts'

const FRIDAY = new Date(2026, 11, 18, 15, 0)

/** Solves `n` puzzles where the league stands. */
function play(p: Progress, league: number, n: number, now = FRIDAY) {
  let last = null
  for (let i = 0; i < n; i++) {
    last = solve(p, league, currentStation(p, league)!, true, now)
    p = last.progress
  }
  return { p, last: last! }
}

describe('leagues', () => {
  it('cover the ratings without gaps', () => {
    for (const [i, league] of LEAGUES.entries()) {
      expect(league.stations).toHaveLength(STATIONS_PER_LEAGUE)
      if (i) expect(league.ratingMin).toBe(LEAGUES[i - 1].ratingMax)
    }
    expect(leagueForRating(100)).toBe(0)
    expect(leagueForRating(578)).toBe(0)
    expect(leagueForRating(950)).toBe(2)
    expect(leagueForRating(3100)).toBe(LEAGUES.length - 1)
  })

  it('have 70 playable puzzles each, none twice', async () => {
    const ids = new Set<string>()
    for (const [i, league] of LEAGUES.entries()) {
      const puzzles = await loadLeaguePuzzles(i)
      expect(puzzles).toHaveLength(STATIONS_PER_LEAGUE * PUZZLES_PER_STATION)
      for (const p of puzzles) {
        ids.add(p.id)
        expect(p.rating).toBeGreaterThanOrEqual(league.ratingMin)
        expect(p.rating).toBeLessThan(league.ratingMax)
        expect(p.moves.length % 2).toBe(0)
        const chess = new Chess(p.fen)
        for (const m of p.moves)
          chess.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] })
      }
    }
    expect(ids.size).toBe(490)
  })
})

describe('progress', () => {
  it('opens the league that fits the rating, once', () => {
    const p = place(newProgress(FRIDAY), 1300)
    expect(p.unlocked).toBe(3)
    expect(p.week.league).toBe(3)
    expect(place(p, 2500)).toBe(p)
    expect(isOpen(p, 3, 0)).toBe(true)
    expect(isOpen(p, 3, 1)).toBe(false)
    expect(isOpen(p, 4, 0)).toBe(false)
  })

  it('finishes a station after ten puzzles and opens the next', () => {
    const { p, last } = play(newProgress(FRIDAY), 0, 10)
    expect(last.stars).toBe(3)
    expect(currentStation(p, 0)).toBe(1)
    expect(leagueSolved(p, 0)).toBe(10)
    expect(p.run).toBe(10)
  })

  it('takes stars for mistakes', () => {
    expect([0, 1, 10, 11].map(starsFor)).toEqual([3, 2, 2, 1])
    let p = play(newProgress(FRIDAY), 0, 4).p
    p = miss(p, 0, 0)
    expect(p.run).toBe(0)
    expect(play(p, 0, 6).p.stations[0][0].stars).toBe(2)
  })

  it('promotes to the next league after 70 puzzles', () => {
    const { p, last } = play(newProgress(FRIDAY), 0, 70)
    expect(last.leagueDone).toBe(true)
    expect(p.unlocked).toBe(1)
    expect(currentStation(p, 0)).toBeNull()
  })

  it('keeps the better stars and gives few points when a station is repeated', () => {
    let p = play(newProgress(FRIDAY), 0, 10).p
    p = miss(p, 0, 0)
    for (let i = 0; i < 10; i++) {
      const s = solve(p, 0, 0, true, FRIDAY)
      expect(s.points).toBe(3)
      p = s.progress
    }
    expect(p.stations[0][0].stars).toBe(3)
    expect(p.unlocked).toBe(0)
  })

  it('gives more points for a run, the boss and higher leagues, half after a mistake', () => {
    const p = newProgress(FRIDAY)
    expect(solve(p, 0, 0, true, FRIDAY).points).toBe(10)
    expect(play(p, 0, 2).last.points).toBe(11)
    expect(play(p, 0, 10).last.points).toBe(29)
    expect(solve(p, 0, 0, false, FRIDAY).points).toBe(5)
    expect(solve({ ...p, unlocked: 4 }, 4, 0, true, FRIDAY).points).toBe(18)
  })

  it('counts days in a row', () => {
    const p = play(newProgress(FRIDAY), 0, 2).p
    expect(dayStreak(p, FRIDAY)).toBe(1)
    const saturday = new Date(2026, 11, 19, 9)
    expect(dayStreak(p, saturday)).toBe(1)
    const next = play(p, 0, 1, saturday).p
    expect(dayStreak(next, saturday)).toBe(2)
    expect(dayStreak(next, new Date(2026, 11, 22))).toBe(0)
  })

  it('survives saving and drops broken data', () => {
    const { p } = play(newProgress(FRIDAY), 0, 13)
    expect(parseProgress(JSON.stringify(p), FRIDAY)).toEqual(p)
    expect(parseProgress('{oops', FRIDAY)).toEqual(newProgress(FRIDAY))
    expect(parseProgress('{"unlocked":99,"stations":[[null]],"cups":[1]}', FRIDAY)).toEqual({
      ...newProgress(FRIDAY),
      unlocked: 6,
    })
  })
})

describe('weekly table', () => {
  it('runs from Monday to Sunday', () => {
    expect(weekId(FRIDAY)).toBe('2026-12-14')
    expect(weekId(new Date(2026, 11, 20, 23, 59))).toBe('2026-12-14')
    expect(weekId(new Date(2026, 11, 21))).toBe('2026-12-21')
    expect(daysLeft(FRIDAY)).toBe(3)
  })

  it('has nine bots that only ever gain points during the week', () => {
    for (let league = 0; league < LEAGUES.length; league++) {
      let before = new Map<string, number>()
      for (let hour = 0; hour < 168; hour += 5) {
        const table = standings('2026-12-14', league, 0, new Date(2026, 11, 14, hour))
        expect(table).toHaveLength(10)
        const now = new Map(table.map((r) => [r.name, r.points]))
        for (const [name, points] of before) expect(now.get(name)).toBeGreaterThanOrEqual(points)
        before = now
      }
    }
  })

  it('gives a cup for the first three and starts the new week at zero', () => {
    const monday = new Date(2026, 11, 21, 10)
    const p = newProgress(FRIDAY)
    const strong = rollWeek({ ...p, week: { ...p.week, points: 5000 } }, monday)
    expect(strong.cups).toEqual([{ week: '2026-12-14', league: 0, place: 1 }])
    expect(strong.week).toEqual({ id: '2026-12-21', league: 0, points: 0 })
    expect(rollWeek({ ...p, week: { ...p.week, points: 1 } }, monday).cups).toEqual([])
    expect(rollWeek(p, monday).cups).toEqual([])
    expect(rollWeek(strong, monday)).toBe(strong)
  })

  it('puts the player ahead of a bot with equal points', () => {
    const end = weekEnd('2026-12-14')
    const first = standings('2026-12-14', 0, 0, end)[0]
    expect(myPlace(standings('2026-12-14', 0, first.points, end))).toBe(1)
  })
})
