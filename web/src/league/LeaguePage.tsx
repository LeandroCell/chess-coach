import { useEffect, useState, type CSSProperties } from 'react'
import { api } from '../api/client.ts'
import { BOTS } from '../coach/bots.ts'
import { chesscomEstimate } from '../puzzles/puzzle.ts'
import { duelLeague, DUELS, stormStart } from './arena.ts'
import { bossOf } from './bosses.ts'
import { DuelRun } from './DuelRun.tsx'
import { LeagueRun } from './LeagueRun.tsx'
import { LEAGUES, PUZZLES_PER_STATION, STATIONS_PER_LEAGUE } from './leagues.ts'
import { pieceUrl } from './pieceArt.ts'
import {
  crowns,
  currentStation,
  dayStreak,
  finishDuel,
  finishStorm,
  isOpen,
  leagueDone,
  leagueSolved,
  leagueStars,
  loadProgress,
  nextDuel,
  place,
  saveProgress,
  type Progress,
} from './progress.ts'
import { loadArenaPuzzles, loadLeaguePuzzles, type LeaguePuzzle } from './puzzles.ts'
import { Stars } from './Stars.tsx'
import { StormRun } from './StormRun.tsx'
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

type Run =
  | { kind: 'station'; league: number; station: number; puzzles: LeaguePuzzle[] }
  | { kind: 'duel'; duel: number; puzzles: LeaguePuzzle[]; round: number }
  | { kind: 'storm'; league: number; puzzles: LeaguePuzzle[]; round: number }

/** The puzzle leagues: ladder, stage of the chosen league, duel, storm, table and records. */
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

  async function open(load: () => Promise<Run>) {
    setError(false)
    try {
      setRun(await load())
      window.scrollTo(0, 0)
    } catch {
      setError(true)
    }
  }

  const playStation = (station: number) =>
    void open(async () => ({
      kind: 'station',
      league,
      station,
      puzzles: await loadLeaguePuzzles(league),
    }))

  const playDuel = (duel: number) =>
    void open(async () => ({
      kind: 'duel',
      duel,
      puzzles: await loadArenaPuzzles(duelLeague(duel)),
      round: Date.now(),
    }))

  const playStorm = () =>
    void open(async () => {
      const from = stormStart(progress.unlocked)
      const leagues = LEAGUES.map((_, i) => i).filter((i) => i >= from)
      const puzzles = (await Promise.all(leagues.map(loadArenaPuzzles))).flat()
      return { kind: 'storm', league: from, puzzles, round: Date.now() }
    })

  function exit() {
    setRun(null)
    setChosen(null)
  }

  if (run?.kind === 'station')
    return (
      <LeagueRun
        league={run.league}
        station={run.station}
        puzzles={run.puzzles}
        progress={progress}
        onProgress={setProgress}
        onExit={exit}
      />
    )

  if (run?.kind === 'duel')
    return (
      <DuelRun
        key={run.round}
        duel={run.duel}
        puzzles={run.puzzles}
        onFinish={(solved) => {
          const done = finishDuel(progress, run.duel, solved, new Date())
          setProgress(done.progress)
          return done.points
        }}
        onNext={run.duel < DUELS - 1 ? () => playDuel(run.duel + 1) : null}
        onAgain={() => playDuel(run.duel)}
        onExit={exit}
      />
    )

  if (run?.kind === 'storm')
    return (
      <StormRun
        key={run.round}
        league={run.league}
        puzzles={run.puzzles}
        best={progress.storm}
        onFinish={(score) => {
          const done = finishStorm(progress, score, new Date())
          setProgress(done.progress)
          return done
        }}
        onAgain={playStorm}
        onExit={exit}
      />
    )

  return (
    <section className="league" data-league={LEAGUES[league].id}>
      <Ladder progress={progress} chosen={league} onChoose={setChosen} />
      {error && (
        <p className="stats-error">Die Puzzles ließen sich nicht laden. Versuch es noch mal.</p>
      )}
      <Stage progress={progress} league={league} onPlay={playStation} />
      <div className="league-modes">
        <DuelCard progress={progress} onPlay={playDuel} />
        <button className="league-mode" data-mode="storm" onClick={playStorm}>
          <b className="league-mode-mark">3:00</b>
          <span>
            <strong>Puzzle-Sturm</strong>
            <span>So viele Puzzles wie möglich in drei Minuten. Jedes wird etwas schwerer.</span>
            <em>{progress.storm ? `Dein Rekord: ${progress.storm}` : 'Noch kein Rekord'}</em>
          </span>
        </button>
      </div>
      <div className="league-lower">
        <WeeklyTable progress={progress} />
        <Records progress={progress} />
      </div>
    </section>
  )
}

interface StageProps {
  progress: Progress
  league: number
  onPlay: (station: number) => void
}

/** The chosen league: its next boss, the button to play and the seven stations. */
function Stage({ progress, league, onPlay }: StageProps) {
  const { name, stations } = LEAGUES[league]
  const locked = league > progress.unlocked
  const next = currentStation(progress, league)
  // Locked or finished: the king of the league is on stage.
  const shown = locked || next === null ? STATIONS_PER_LEAGUE - 1 : next
  const boss = bossOf(league, shown)
  return (
    <section className="league-detail">
      <div className="league-hero" data-locked={locked}>
        <div>
          <h2>{name}</h2>
          <p>
            Puzzles für {strength(league)}. {leagueSolved(progress, league)} von {TOTAL} gelöst,{' '}
            {leagueStars(progress, league)} von {3 * STATIONS_PER_LEAGUE} Sternen.
          </p>
          <blockquote>
            „{!locked && next === null ? boss.last : boss.intro}“<cite>{boss.name}</cite>
          </blockquote>
          {locked ? (
            <p>Gesperrt. Schaff zuerst die {LEAGUES[league - 1].name}.</p>
          ) : next === null ? (
            <p>Geschafft. Hol dir die fehlenden Sterne und Kronen.</p>
          ) : (
            <button className="league-play" onClick={() => onPlay(next)}>
              {leagueSolved(progress, league) === 0 ? 'Losspielen' : 'Weiterspielen'}
              <small>
                Station {next + 1}: {stations[next].label}
              </small>
            </button>
          )}
        </div>
        <img alt="" src={pieceUrl(`b${stations[shown].boss}`)} />
      </div>
      <ol className="league-stations">
        {stations.map((station, i) => {
          const { stars, solved, crown } = progress.stations[league][i]
          const open = isOpen(progress, league, i)
          return (
            <li key={i}>
              <button
                disabled={!open}
                data-state={stars ? 'done' : open ? 'open' : 'locked'}
                title={`Boss: ${bossOf(league, i).name}`}
                onClick={() => onPlay(i)}
              >
                <span className="league-tile-face">
                  <img alt="" src={pieceUrl(`b${station.boss}`)} />
                  {crown && <Crown />}
                </span>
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
  )
}

const Crown = () => (
  <svg className="league-crown" viewBox="0 0 24 20" role="img" aria-label="Krone">
    <path d="M2 4l5 5 5-8 5 8 5-5-2 14H4z" />
  </svg>
)

function DuelCard({ progress, onPlay }: { progress: Progress; onPlay: (duel: number) => void }) {
  const latest = nextDuel(progress)
  const [picked, setPicked] = useState<number | null>(null)
  const duel = picked ?? latest
  const bot = BOTS[duel]
  const beaten = progress.duels.includes(duel)
  return (
    <div className="league-mode" data-mode="duel">
      <span className="league-mode-mark" aria-hidden>
        {bot.face}
      </span>
      <span>
        <strong>Duell gegen {bot.name}</strong>
        <span>{bot.tagline}. Wer zuerst zehn Puzzles löst, gewinnt.</span>
        <em>
          {beaten ? 'Schon besiegt' : `Gegner ${duel + 1} von ${DUELS}`}, {progress.duels.length}{' '}
          besiegt
        </em>
        <span className="league-mode-actions">
          <button className="league-play" onClick={() => onPlay(duel)}>
            Herausfordern
          </button>
          <button
            className="league-back"
            aria-label="Vorheriger Gegner"
            disabled={duel === 0}
            onClick={() => setPicked(duel - 1)}
          >
            ◀
          </button>
          <button
            className="league-back"
            aria-label="Nächster Gegner"
            disabled={duel >= latest}
            onClick={() => setPicked(duel + 1)}
          >
            ▶
          </button>
        </span>
      </span>
    </div>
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
          <dt>Kronen (Boss per K.O.)</dt>
          <dd>
            {crowns(progress)} von {LEAGUES.length * STATIONS_PER_LEAGUE}
          </dd>
        </div>
        <div>
          <dt>Bots im Duell besiegt</dt>
          <dd>
            {progress.duels.length} von {DUELS}
          </dd>
        </div>
        <div>
          <dt>Rekord im Sturm</dt>
          <dd>{progress.storm}</dd>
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
