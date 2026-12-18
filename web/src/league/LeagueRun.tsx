import { useEffect, useRef, useState } from 'react'
import { LeagueBoard } from './LeagueBoard.tsx'
import { LEAGUES, PUZZLES_PER_STATION } from './leagues.ts'
import { enemyPiece } from './march/layout.ts'
import { play, setSoundOn, soundOn } from './march/sound.ts'
import { MarchView, type MarchHandle } from './MarchView.tsx'
import { pieceUrl } from './pieceArt.ts'
import { miss, solve, starsFor, type Progress } from './progress.ts'
import { puzzleIndex, type LeaguePuzzle } from './puzzles.ts'
import { logSolved, reportTry, type Effort } from './report.ts'
import { Stars } from './Stars.tsx'
import { myPlace, standings } from './weekly.ts'

/** How long a solved puzzle stays on the board before the next one comes. */
const NEXT_MS = 900

interface Props {
  league: number
  /** Station to start with. */
  station: number
  puzzles: LeaguePuzzle[]
  progress: Progress
  onProgress: (next: Progress) => void
  onExit: () => void
}

interface Result {
  stars: number
  misses: number
  leagueDone: boolean
}

const mistakes = (n: number) => (n === 0 ? 'Kein Fehler, kein Tipp.' : `Fehler und Tipps: ${n}`)

/** Playing a station: the puzzle in front, the march small beside it. */
export function LeagueRun({ league, station, puzzles, progress, onProgress, onExit }: Props) {
  // Repeating a finished station ends after it; otherwise the march goes on.
  const [repeat] = useState(progress.stations[league][station].stars > 0)
  const [at, setAt] = useState({ station, number: progress.stations[league][station].solved })
  const [reward, setReward] = useState<string | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const [sound, setSound] = useState(soundOn)
  const march = useRef<MarchHandle>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const { name, stations, becomes, shout } = LEAGUES[league]
  const current = stations[at.station]
  const puzzle = puzzles[puzzleIndex(at.station, at.number)]
  const { week } = progress
  const rank = myPlace(standings(week.id, week.league, week.points, new Date()))

  function onMiss(moves: string[], effort: Effort) {
    onProgress(miss(progress, league, at.station))
    // Only the first finished try is rated, so later wrong moves need no request.
    if (effort.misses === 1) reportTry(puzzle.id, moves, effort)
    march.current?.miss()
    play('wrong')
  }

  function onSolved(moves: string[], effort: Effort) {
    const clean = effort.misses === 0 && effort.hintsUsed === 0
    const { misses } = progress.stations[league][at.station]
    const solved = solve(progress, league, at.station, clean, new Date())
    onProgress(solved.progress)
    reportTry(puzzle.id, moves, effort)
    logSolved(puzzle, current.theme, effort)
    const { run } = solved.progress
    setReward(`+${solved.points} Punkte${run >= 3 ? `, ${run} in Folge` : ''}`)
    march.current?.hit(run)
    if (solved.stars === null) {
      play('solved', run)
      timer.current = setTimeout(() => {
        setReward(null)
        setAt((a) => ({ ...a, number: a.number + 1 }))
      }, NEXT_MS)
      return
    }
    play('station')
    if (solved.leagueDone) march.current?.promote()
    setResult({ stars: solved.stars, misses, leagueDone: solved.leagueDone })
  }

  function nextStation() {
    setResult(null)
    setReward(null)
    setAt((a) => ({ station: a.station + 1, number: 0 }))
  }

  const beaten = at.number + (reward ? 1 : 0)

  return (
    <section className="league-run" data-league={LEAGUES[league].id}>
      <header className="league-run-head">
        <button className="league-back" onClick={onExit}>
          Zur Übersicht
        </button>
        <h2>{current.label}</h2>
        <span>
          {name}, Station {at.station + 1} von {stations.length}
        </span>
        <button
          className="league-back"
          aria-pressed={sound}
          onClick={() => {
            setSoundOn(!sound)
            setSound(!sound)
          }}
        >
          {sound ? 'Ton an' : 'Ton aus'}
        </button>
      </header>

      <div className="league-run-layout">
        <LeagueBoard
          key={puzzle.id}
          puzzle={puzzle}
          onMiss={onMiss}
          onHint={() => onProgress(miss(progress, league, at.station))}
          onSolved={onSolved}
          reward={reward}
        />

        <aside className="league-side">
          <MarchView ref={march} league={league} beaten={puzzleIndex(at.station, at.number)} />
          <ol
            className="league-enemies"
            aria-label={`${beaten} von ${PUZZLES_PER_STATION} Gegnern besiegt`}
          >
            {Array.from({ length: PUZZLES_PER_STATION }, (_, i) => (
              <li key={i} data-state={i < beaten ? 'beaten' : i === beaten ? 'next' : 'ahead'}>
                <img alt="" src={pieceUrl(`b${enemyPiece(i, current.boss)}`)} />
              </li>
            ))}
          </ol>

          {result ? (
            <div className="league-result">
              <strong>
                {result.leagueDone ? `${name} geschafft! ${shout}` : 'Station geschafft!'}
              </strong>
              {result.leagueDone && <img alt="" src={pieceUrl(`w${becomes}`)} />}
              <Stars count={result.stars} size={40} />
              <p>{mistakes(result.misses)}</p>
              {result.leagueDone || repeat ? (
                <button className="puzzle-next" onClick={onExit} autoFocus>
                  {result.leagueDone && league < LEAGUES.length - 1
                    ? `Aufsteigen: ${LEAGUES[league + 1].name}`
                    : 'Zur Übersicht'}
                </button>
              ) : (
                <button className="puzzle-next" onClick={nextStation} autoFocus>
                  Weiter: {stations[at.station + 1].label}
                </button>
              )}
            </div>
          ) : (
            <dl className="league-facts">
              <div>
                <dt>Sterne</dt>
                <dd>
                  <Stars count={starsFor(progress.stations[league][at.station].misses)} />
                </dd>
              </div>
              <div>
                <dt>In Folge</dt>
                <dd>{progress.run}</dd>
              </div>
              <div>
                <dt>Diese Woche</dt>
                <dd>Platz {rank}</dd>
              </div>
              <div>
                <dt>Punkte</dt>
                <dd>{week.points}</dd>
              </div>
            </dl>
          )}
        </aside>
      </div>
    </section>
  )
}
