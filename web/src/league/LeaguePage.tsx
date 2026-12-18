import { useEffect, useState, type CSSProperties } from 'react'
import { api } from '../api/client.ts'
import { chesscomEstimate } from '../puzzles/puzzle.ts'
import { LeagueRun } from './LeagueRun.tsx'
import { LEAGUES, PUZZLES_PER_STATION, STATIONS_PER_LEAGUE } from './leagues.ts'
import { pieceUrl } from './pieceArt.ts'
import {
  currentStation,
  dayStreak,
  isOpen,
  leagueDone,
  leagueSolved,
  leagueStars,
  loadProgress,
  place,
  saveProgress,
  type Progress,
} from './progress.ts'
import { loadLeaguePuzzles, type LeaguePuzzle } from './puzzles.ts'
import { Stars } from './Stars.tsx'
import { daysLeft, myPlace, standings } from './weekly.ts'
import './league.css'

const TOTAL = STATIONS_PER_LEAGUE * PUZZLES_PER_STATION
const CUP_NAMES = { 1: 'Gold', 2: 'Silber', 3: 'Bronze' } as const
const dayFormat = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long' })

/** Strength of the puzzles on the Chess.com scale. */
function strength(league: number): string {
  const { ratingMin, ratingMax } = LEAGUES[league]
  const from = chesscomEstimate(ratingMin)
  return league === LEAGUES.length - 1
    ? `ab etwa ${from} Elo`
    : `etwa ${from} bis ${chesscomEstimate(ratingMax)} Elo`
}

interface Run {
  league: number
  station: number
  puzzles: LeaguePuzzle[]
}

/** The puzzle leagues: ladder, stations of the chosen league, weekly table and cups. */
export function LeaguePage() {
  const [progress, setProgress] = useState<Progress>(() => loadProgress(new Date()))
  const [chosen, setChosen] = useState<number | null>(null)
  const [run, setRun] = useState<Run | null>(null)
  const [error, setError] = useState(false)

  // First visit: start in the league that fits the puzzle rating. Without the backend the
  // pawn league is open, and the next visit tries again.
  const { placed } = progress
  useEffect(() => {
    if (placed) return
    let current = true
    api
      .GET('/api/puzzles/rating')
      .then(({ data }) => {
        if (current && data) setProgress((p) => place(p, data.rating))
      })
      .catch(() => undefined)
    return () => {
      current = false
    }
  }, [placed])

  useEffect(() => saveProgress(progress), [progress])

  const league = chosen ?? progress.unlocked

  async function start(station: number) {
    setError(false)
    try {
      setRun({ league, station, puzzles: await loadLeaguePuzzles(league) })
    } catch {
      setError(true)
    }
  }

  if (run)
    return (
      <LeagueRun
        {...run}
        progress={progress}
        onProgress={setProgress}
        onExit={() => {
          setRun(null)
          setChosen(null)
        }}
      />
    )

  const { id, name, stations } = LEAGUES[league]
  const next = currentStation(progress, league)
  const solved = leagueSolved(progress, league)

  return (
    <section className="league" data-league={id}>
      <Ladder progress={progress} chosen={league} onChoose={setChosen} />

      <section className="league-detail">
        <header>
          <div>
            <h2>{name}</h2>
            <p>
              Puzzles für {strength(league)}. {solved} von {TOTAL} gelöst,{' '}
              {leagueStars(progress, league)} von {3 * STATIONS_PER_LEAGUE} Sternen.
            </p>
          </div>
          {league > progress.unlocked ? (
            <p>Gesperrt. Schaff zuerst die {LEAGUES[league - 1].name}.</p>
          ) : next === null ? (
            <p>Geschafft. Für mehr Sterne kannst du jede Station wiederholen.</p>
          ) : (
            <button className="league-play" onClick={() => void start(next)}>
              {solved === 0 ? 'Losspielen' : 'Weiterspielen'}
              <small>
                Station {next + 1}: {stations[next].label}
              </small>
            </button>
          )}
        </header>
        {error && (
          <p className="stats-error">Die Puzzles ließen sich nicht laden. Versuch es noch mal.</p>
        )}
        <ol className="league-stations">
          {stations.map((station, i) => {
            const { stars, solved } = progress.stations[league][i]
            const open = isOpen(progress, league, i)
            return (
              <li key={i}>
                <button
                  disabled={!open}
                  data-state={stars ? 'done' : open ? 'open' : 'locked'}
                  onClick={() => void start(i)}
                >
                  <img alt="" src={pieceUrl(`b${station.boss}`)} />
                  <strong>{station.label}</strong>
                  {stars ? (
                    <Stars count={stars} />
                  ) : (
                    <span>{open ? `${solved} von ${PUZZLES_PER_STATION}` : 'Gesperrt'}</span>
                  )}
                </button>
              </li>
            )
          })}
        </ol>
      </section>

      <div className="league-lower">
        <WeeklyTable progress={progress} />
        <Records progress={progress} />
      </div>
    </section>
  )
}

interface LadderProps {
  progress: Progress
  chosen: number
  onChoose: (league: number) => void
}

/** Seven steps up; on each stands the piece of the league. */
function Ladder({ progress, chosen, onChoose }: LadderProps) {
  const status = (i: number) =>
    i > progress.unlocked
      ? 'Gesperrt'
      : leagueDone(progress, i)
        ? 'Geschafft'
        : `${leagueSolved(progress, i)} von ${TOTAL}`
  return (
    <ol className="league-ladder" aria-label="Ligen">
      {LEAGUES.map(({ id, name, piece }, i) => {
        const open = i <= progress.unlocked
        return (
          <li key={id} data-league={id} style={{ '--step': i } as CSSProperties}>
            <button
              aria-label={`${name}, ${status(i)}`}
              aria-pressed={i === chosen}
              data-open={open}
              data-current={i === progress.unlocked}
              onClick={() => onChoose(i)}
            >
              <img alt="" src={pieceUrl(open ? `w${piece}` : `b${piece}`)} />
              <span className="league-step">
                <strong>{name}</strong>
                <span>{status(i)}</span>
              </span>
            </button>
          </li>
        )
      })}
    </ol>
  )
}

function WeeklyTable({ progress }: { progress: Progress }) {
  const now = new Date()
  const { id, league, points } = progress.week
  const table = standings(id, league, points, now)
  const rank = myPlace(table)
  const left = daysLeft(now)
  return (
    <section className="league-week">
      <h2>Wochentabelle</h2>
      <p>
        {LEAGUES[league].name}, {left === 1 ? 'endet heute' : `noch ${left} Tage`}. Die ersten drei
        bekommen einen Pokal. Deine Gegner sind Bots.
      </p>
      <ol>
        {table.map((row) => (
          <li key={row.name} data-me={row.me} data-cup={row.place <= 3 ? row.place : undefined}>
            <span className="league-place">{row.place}</span>
            <span className="league-face" aria-hidden>
              {row.me ? <img alt="" src={pieceUrl(`w${LEAGUES[league].piece}`)} /> : row.face}
            </span>
            <span>{row.name}</span>
            <span className="league-points">{row.points}</span>
          </li>
        ))}
      </ol>
      <p className="league-week-goal">
        {rank === 1
          ? 'Du führst die Tabelle an.'
          : `Dir fehlen ${Math.max(1, table[rank - 2].points - points)} Punkte bis Platz ${rank - 1}.`}
      </p>
    </section>
  )
}

function Records({ progress }: { progress: Progress }) {
  return (
    <section className="league-records">
      <h2>Deine Erfolge</h2>
      <dl className="league-facts">
        <div>
          <dt>Tage in Folge</dt>
          <dd>{dayStreak(progress, new Date())}</dd>
        </div>
        <div>
          <dt>Beste Serie ohne Fehler</dt>
          <dd>{progress.bestRun}</dd>
        </div>
        <div>
          <dt>Punkte insgesamt</dt>
          <dd>{progress.points}</dd>
        </div>
      </dl>
      <h3>Pokale</h3>
      {progress.cups.length === 0 ? (
        <p>Noch keiner. Werde bis Sonntagabend Erster, Zweiter oder Dritter der Wochentabelle.</p>
      ) : (
        <ul className="league-cups">
          {progress.cups.toReversed().map((cup) => (
            <li key={cup.week} data-cup={cup.place}>
              <svg viewBox="0 0 24 24" width="34" height="34" aria-hidden>
                <path d="M6 3h12v2h3v3a4 4 0 0 1-4 4 5 5 0 0 1-4 3v3h4v3H7v-3h4v-3a5 5 0 0 1-4-3 4 4 0 0 1-4-4V5h3z" />
              </svg>
              <strong>{CUP_NAMES[cup.place]}</strong>
              <span>
                {LEAGUES[cup.league].name}, Woche ab{' '}
                {dayFormat.format(new Date(`${cup.week}T00:00`))}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
