import { useCallback, useEffect, useRef, useState } from 'react'
import { comboBonus, pickNear, STORM_MS, STORM_PENALTY_MS, stormTarget } from './arena.ts'
import type { BoardFx } from './boardFx.ts'
import { BoardStage } from './BoardStage.tsx'
import { Countdown } from './Countdown.tsx'
import { LeagueBoard } from './LeagueBoard.tsx'
import { LEAGUES } from './leagues.ts'
import { play } from './march/sound.ts'
import type { LeaguePuzzle } from './puzzles.ts'
import { RunHead } from './RunHead.tsx'

const NEXT_MS = 300
const LOST_MS = 900

interface Props {
  /** League the storm starts in. */
  league: number
  puzzles: LeaguePuzzle[]
  best: number
  onFinish: (score: number) => { points: number; record: boolean }
  onAgain: () => void
  onExit: () => void
}

/** As many puzzles as possible in three minutes, each a little harder than the one before. */
export function StormRun({ league, puzzles, best: before, onFinish, onAgain, onExit }: Props) {
  const [played, setPlayed] = useState<{ puzzle: LeaguePuzzle; used: Set<string> }>(() => {
    const puzzle = pickNear(puzzles, new Set(), stormTarget(league, 0), Math.random)!
    return { puzzle, used: new Set([puzzle.id]) }
  })
  /** The record before this storm. */
  const [best] = useState(before)
  /** When time is up; null before the start. */
  const [end, setEnd] = useState<number | null>(null)
  const [score, setScore] = useState(0)
  const [combo, setCombo] = useState(0)
  const [result, setResult] = useState<{ points: number; record: boolean } | null>(null)
  const fx = useRef<BoardFx>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const start = useCallback(() => setEnd(Date.now() + STORM_MS), [])

  function finish() {
    clearTimeout(timer.current)
    const done = onFinish(score)
    play(done.record ? 'ascend' : 'station')
    setResult(done)
  }

  // Runs after every render, so the timer always ends with the latest score and time.
  useEffect(() => {
    if (end === null || result) return
    const t = setTimeout(finish, Math.max(0, end - Date.now()))
    return () => clearTimeout(t)
  })

  function next(ms: number) {
    timer.current = setTimeout(() => {
      const { used } = played
      const puzzle = pickNear(puzzles, used, stormTarget(league, used.size), Math.random)
      if (puzzle) setPlayed({ puzzle, used: new Set([...used, puzzle.id]) })
      else finish()
    }, ms)
  }

  function onSolved() {
    const bonus = comboBonus(combo + 1)
    setScore(score + 1)
    setCombo(combo + 1)
    if (bonus) {
      setEnd((t) => t! + bonus)
      fx.current?.say(`+${bonus / 1000} Sekunden!`)
    }
    play('solved', combo + 1)
    next(NEXT_MS)
  }

  function onMiss() {
    setCombo(0)
    setEnd((t) => t! - STORM_PENALTY_MS)
    play('wrong')
    next(LOST_MS)
  }

  const toBonus = 5 - (combo % 5)

  return (
    <section className="league-run" data-league={LEAGUES[league].id} data-storm>
      <RunHead title="Puzzle-Sturm" detail="Drei Minuten, so viele du schaffst." onExit={onExit} />
      <div className="league-run-layout">
        <BoardStage ref={fx} run={combo}>
          {end === null ? (
            <Countdown onGo={start} />
          ) : result ? (
            <div className="league-blank league-verdict">
              <h2>{result.record ? 'Neuer Rekord!' : 'Zeit um!'}</h2>
              <strong>{score}</strong>
              <p>
                {result.record ? `Vorher ${best}. ` : `Dein Rekord: ${best}. `}+{result.points}{' '}
                Punkte für die Woche
              </p>
              <button className="league-play" onClick={onAgain} autoFocus>
                Noch mal
              </button>
            </div>
          ) : (
            <LeagueBoard
              key={played.puzzle.id}
              puzzle={played.puzzle}
              fx={fx}
              onMiss={onMiss}
              onSolved={onSolved}
              reward={null}
              quick
            />
          )}
        </BoardStage>

        <aside className="league-side">
          <Clock end={result ? 0 : end} />
          <div className="league-score">
            <b>{score}</b>
            <span>gelöst, Rekord {Math.max(best, score)}</span>
          </div>
          <div className="league-combo">
            <span className="league-pips" aria-hidden>
              {Array.from({ length: 5 }, (_, i) => (
                <i key={i} data-on={i < combo % 5} />
              ))}
            </span>
            <p>
              Noch {toBonus} in Folge für +{comboBonus(combo + toBonus) / 1000} Sekunden
            </p>
          </div>
          <p className="league-note">
            Ein falscher Zug kostet 10 Sekunden. Der Sturm zählt nicht für dein Puzzle-Rating.
          </p>
        </aside>
      </div>
    </section>
  )
}

/** Own component, so the board is not drawn again with every tick. */
function Clock({ end }: { end: number | null }) {
  const [left, setLeft] = useState(STORM_MS)
  useEffect(() => {
    if (end === null) return
    const show = () => setLeft(Math.max(0, end - Date.now()))
    const timer = setInterval(show, 100)
    return () => clearInterval(timer)
  }, [end])
  const seconds = Math.ceil(left / 1000)
  return (
    <div className="league-clock" role="timer" data-low={seconds <= 20}>
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
    </div>
  )
}
