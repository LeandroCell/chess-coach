import { useEffect, useRef, useState } from 'react'
import { Ascension } from './Ascension.tsx'
import type { BoardFx } from './boardFx.ts'
import { BoardStage } from './BoardStage.tsx'
import { bossOf, bossSays } from './bosses.ts'
import { LeagueBoard } from './LeagueBoard.tsx'
import { LEAGUES, PUZZLES_PER_STATION } from './leagues.ts'
import { enemyPiece } from './march/layout.ts'
import { play } from './march/sound.ts'
import { MarchView, type MarchHandle } from './MarchView.tsx'
import { pieceUrl } from './pieceArt.ts'
import { koSeconds, leagueStars, miss, solve, starsFor, type Progress } from './progress.ts'
import { puzzleIndex, type LeaguePuzzle } from './puzzles.ts'
import { logSolved, reportTry, type Effort } from './report.ts'
import { RunHead } from './RunHead.tsx'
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
  ko: boolean
  leagueDone: boolean
}

/** Playing a station: the puzzle in front, boss and march small beside it. */
export function LeagueRun({ league, station, puzzles, progress, onProgress, onExit }: Props) {
  // Repeating a finished station ends after it; otherwise the march goes on.
  const [repeat] = useState(progress.stations[league][station].stars > 0)
  const [at, setAt] = useState({ station, number: progress.stations[league][station].solved })
  const [reward, setReward] = useState<string | null>(null)
  const [missed, setMissed] = useState(false)
  const [result, setResult] = useState<Result | null>(null)
  const march = useRef<MarchHandle>(null)
  const fx = useRef<BoardFx>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const { id, name, stations } = LEAGUES[league]
  const current = stations[at.station]
  const { misses } = progress.stations[league][at.station]
  const puzzle = puzzles[puzzleIndex(at.station, at.number)]
  const boss = bossOf(league, at.station)
  const bossFight = at.number === PUZZLES_PER_STATION - 1
  const { week } = progress
  const rank = myPlace(standings(week.id, week.league, week.points, new Date()))

  useEffect(() => {
    if (bossFight) play('boss')
  }, [bossFight])

  function slip() {
    setMissed(true)
    onProgress(miss(progress, league, at.station))
  }

  function onMiss(moves: string[], effort: Effort) {
    slip()
    // Only the first finished try is rated, so later wrong moves need no request.
    if (effort.misses === 1) reportTry(puzzle.id, moves, effort)
    march.current?.miss()
    play('wrong')
  }

  function onSolved(moves: string[], effort: Effort, mate: boolean) {
    const clean = effort.misses === 0 && effort.hintsUsed === 0
    const solved = solve(progress, league, at.station, clean, new Date(), effort.seconds)
    onProgress(solved.progress)
    reportTry(puzzle.id, moves, effort)
    logSolved(puzzle, current.theme, effort)
    const { run } = solved.progress
    setReward(`+${solved.points} Punkte`)
    if (solved.ko) fx.current?.say('K.O.!', true)
    else if (bossFight || mate) fx.current?.say(mate ? 'Checkmate!' : 'Boss besiegt!', true)
    else if (run >= 3) fx.current?.say(`${run} in Folge!`)
    march.current?.hit(run)
    if (solved.stars === null) {
      play('solved', run)
      timer.current = setTimeout(() => {
        setReward(null)
        setMissed(false)
        setAt((a) => ({ ...a, number: a.number + 1 }))
      }, NEXT_MS)
      return
    }
    play('station')
    const end = { stars: solved.stars, misses, ko: solved.ko, leagueDone: solved.leagueDone }
    // The last mate of a league stays visible for a moment before the ceremony.
    if (solved.leagueDone) timer.current = setTimeout(() => setResult(end), 2 * NEXT_MS)
    else setResult(end)
  }

  function nextStation() {
    setResult(null)
    setReward(null)
    setMissed(false)
    setAt((a) => ({ station: a.station + 1, number: 0 }))
  }

  const beaten = at.number + (reward ? 1 : 0)
  const down = beaten === PUZZLES_PER_STATION

  return (
    <section className="league-run" data-league={id} data-boss={bossFight}>
      <RunHead
        title={current.label}
        detail={`${name}, Station ${at.station + 1} von ${stations.length}`}
        onExit={onExit}
      />
      <div className="league-run-layout">
        <BoardStage ref={fx} run={progress.run}>
          <LeagueBoard
            key={puzzle.id}
            puzzle={puzzle}
            fx={fx}
            onMiss={onMiss}
            onHint={slip}
            onSolved={onSolved}
            reward={reward}
          />
        </BoardStage>

        <aside className="league-side">
          <div className="league-boss" data-down={down} data-mood={missed ? 'gloat' : undefined}>
            <img alt="" src={pieceUrl(`b${current.boss}`)} />
            <div>
              <strong>{boss.name}</strong>
              <p>
                {down
                  ? boss.last
                  : bossSays(boss, { number: at.number, misses, run: progress.run, missed })}
              </p>
            </div>
          </div>
          {bossFight && !down && !missed && (
            <div className="league-ko">
              <span>K.O. in {koSeconds(league)} Sekunden: Krone</span>
              <i style={{ animationDuration: `${koSeconds(league)}s` }} />
            </div>
          )}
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
          <MarchView ref={march} league={league} beaten={puzzleIndex(at.station, at.number)} />

          {result ? (
            <div className="league-result">
              <strong>{result.ko ? 'Station geschafft, per K.O.!' : 'Station geschafft!'}</strong>
              <Stars count={result.stars} size={40} />
              <p>
                {result.misses === 0
                  ? 'Kein Fehler, kein Tipp.'
                  : `Fehler und Tipps: ${result.misses}`}
              </p>
              {repeat ? (
                <button className="puzzle-next" onClick={onExit} autoFocus>
                  Zur Übersicht
                </button>
              ) : (
                !result.leagueDone && (
                  <button className="puzzle-next" onClick={nextStation} autoFocus>
                    Weiter: {stations[at.station + 1].label}
                  </button>
                )
              )}
            </div>
          ) : (
            <dl className="league-facts">
              <div>
                <dt>Sterne</dt>
                <dd>
                  <Stars count={starsFor(misses)} />
                </dd>
              </div>
              <div>
                <dt>In Folge</dt>
                <dd>{progress.run}</dd>
              </div>
              <div>
                <dt>Woche</dt>
                <dd>
                  Platz {rank}, {week.points} Punkte
                </dd>
              </div>
            </dl>
          )}
        </aside>
      </div>
      {result?.leagueDone && (
        <Ascension league={league} stars={leagueStars(progress, league)} onDone={onExit} />
      )}
    </section>
  )
}
