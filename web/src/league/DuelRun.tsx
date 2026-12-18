import { useCallback, useEffect, useRef, useState } from 'react'
import { BOTS } from '../coach/bots.ts'
import { botTimeline, DUEL_GOAL, duelLeague, shuffled } from './arena.ts'
import type { BoardFx } from './boardFx.ts'
import { BoardStage } from './BoardStage.tsx'
import { Countdown } from './Countdown.tsx'
import { LeagueBoard } from './LeagueBoard.tsx'
import { LEAGUES } from './leagues.ts'
import { play } from './march/sound.ts'
import { pieceUrl } from './pieceArt.ts'
import type { LeaguePuzzle } from './puzzles.ts'
import { RunHead } from './RunHead.tsx'

const NEXT_MS = 350
/** After a mistake the right move stays visible for a moment. */
const LOST_MS = 1100

interface Props {
  duel: number
  puzzles: LeaguePuzzle[]
  /** Books the result; returns the points. */
  onFinish: (solved: number) => number
  onNext: (() => void) | null
  onAgain: () => void
  onExit: () => void
}

/** A race: who solves ten puzzles first, the player or the bot? */
export function DuelRun({ duel, puzzles, onFinish, onNext, onAgain, onExit }: Props) {
  const bot = BOTS[duel]
  const league = LEAGUES[duelLeague(duel)]
  const [queue] = useState(() => shuffled(puzzles, Math.random))
  const [started, setStarted] = useState(false)
  const [at, setAt] = useState(0)
  const [mine, setMine] = useState(0)
  const [theirs, setTheirs] = useState(0)
  const [run, setRun] = useState(0)
  const [points, setPoints] = useState<number | null>(null)
  const fx = useRef<BoardFx>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const rival = useRef<ReturnType<typeof setTimeout>[]>([])
  useEffect(() => {
    const list = rival
    return () => {
      clearTimeout(timer.current)
      list.current.forEach(clearTimeout)
    }
  }, [])

  const start = useCallback(() => {
    setStarted(true)
    rival.current = botTimeline(duel, Math.random).map((ms, i) =>
      setTimeout(() => {
        setTheirs(i + 1)
        play('rival')
      }, ms),
    )
  }, [duel])

  function finish(solved: number) {
    clearTimeout(timer.current)
    rival.current.forEach(clearTimeout)
    play(solved >= DUEL_GOAL ? 'station' : 'lost')
    setPoints(onFinish(solved))
  }

  // The bot is first.
  const beaten = theirs >= DUEL_GOAL && points === null
  useEffect(() => {
    if (!beaten) return
    const t = setTimeout(() => finish(mine))
    return () => clearTimeout(t)
  })

  function onSolved() {
    if (points !== null || beaten) return
    setMine(mine + 1)
    setRun(run + 1)
    if (mine + 1 >= DUEL_GOAL) {
      fx.current?.say('Gewonnen!', true)
      finish(mine + 1)
      return
    }
    play('solved', run + 1)
    timer.current = setTimeout(() => setAt(at + 1), NEXT_MS)
  }

  function onMiss() {
    setRun(0)
    play('wrong')
    timer.current = setTimeout(() => setAt(at + 1), LOST_MS)
  }

  const won = mine >= DUEL_GOAL
  const puzzle = queue[at % queue.length]

  return (
    <section className="league-run" data-league={league.id}>
      <RunHead
        title={`Duell gegen ${bot.name}`}
        detail={`Wer zuerst ${DUEL_GOAL} Puzzles löst, gewinnt.`}
        onExit={onExit}
      />
      <div className="league-run-layout">
        <BoardStage ref={fx} run={run}>
          {!started ? (
            <Countdown onGo={start} />
          ) : points !== null ? (
            <div className="league-blank league-verdict">
              <h2>{won ? 'Gewonnen!' : `${bot.name} war schneller`}</h2>
              <strong>
                {mine}:{theirs}
              </strong>
              <p>+{points} Punkte für die Woche</p>
              {won && onNext && (
                <button className="league-play" onClick={onNext} autoFocus>
                  Nächster Gegner: {BOTS[duel + 1].name}
                </button>
              )}
              <button className={won && onNext ? 'league-back' : 'league-play'} onClick={onAgain}>
                {won ? 'Noch mal' : 'Revanche'}
              </button>
            </div>
          ) : (
            <LeagueBoard
              key={`${at}-${puzzle.id}`}
              puzzle={puzzle}
              fx={fx}
              onMiss={onMiss}
              onSolved={onSolved}
              reward={null}
              quick
            />
          )}
        </BoardStage>

        <aside className="league-side league-race">
          <Racer name="Du" face={<img alt="" src={pieceUrl(`w${league.piece}`)} />} solved={mine} />
          <Racer name={bot.name} face={bot.face} solved={theirs} bot />
          <p className="league-note">
            Ein falscher Zug kostet dich das Puzzle. Das Tempo von {bot.name} ist berechnet, und
            Duelle zählen nicht für dein Puzzle-Rating.
          </p>
        </aside>
      </div>
    </section>
  )
}

interface RacerProps {
  name: string
  face: React.ReactNode
  solved: number
  bot?: boolean
}

function Racer({ name, face, solved, bot = false }: RacerProps) {
  return (
    <div className="league-racer" data-bot={bot}>
      <span className="league-racer-face" aria-hidden>
        {face}
      </span>
      <strong>{name}</strong>
      <b>{solved}</b>
      <span className="league-pips" aria-hidden>
        {Array.from({ length: DUEL_GOAL }, (_, i) => (
          <i key={i} data-on={i < solved} />
        ))}
      </span>
    </div>
  )
}
