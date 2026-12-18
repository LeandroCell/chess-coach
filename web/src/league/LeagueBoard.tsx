import type { DrawShape } from '@lichess-org/chessground/draw'
import type { Square } from 'chess.js'
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { ChessBoard } from '../board/ChessBoard.tsx'
import { legalDests, needsPromotion, toSide } from '../board/game.ts'
import { PromotionPicker } from '../board/PromotionPicker.tsx'
import type { BoardFx } from './boardFx.ts'
import { play } from './march/sound.ts'
import { positionAfter } from '../puzzles/puzzle.ts'
import type { LeaguePuzzle } from './puzzles.ts'
import type { Effort } from './report.ts'

const TRIGGER_MS = 450
const QUICK_TRIGGER_MS = 250
const REPLY_MS = 300
/** How long a wrong move stays on the board before it is taken back. */
const WRONG_MS = 800

type Phase = 'waiting' | 'solving' | 'wrong' | 'solved'

interface Props {
  puzzle: LeaguePuzzle
  /** A wrong move, with the player's moves so far. */
  onMiss: (moves: string[], effort: Effort) => void
  onSolved: (moves: string[], effort: Effort, mate: boolean) => void
  fx: RefObject<BoardFx | null>
  /** Called for every hint; without it there are none. */
  onHint?: () => void
  /** Against the clock: a wrong move ends the puzzle and shows the right one. */
  quick?: boolean
  /** Shown next to "Richtig!". */
  reward: string | null
}

const squares = (uci: string) => [uci.slice(0, 2), uci.slice(2, 4)] as [Square, Square]
/** The player's moves of a line that starts with the opponent's move. */
const ownMoves = (line: readonly string[]) => line.filter((_, i) => i % 2 === 1)

const effortOf = ({
  misses,
  hintsUsed,
  started,
}: Omit<Effort, 'seconds'> & { started: number }) => ({
  misses,
  hintsUsed,
  seconds: Math.round((Date.now() - started) / 1000),
})

/**
 * One league puzzle on the board. Give it the puzzle id as key. The moves are checked
 * here against the solution that comes with the league, so it goes on without waiting;
 * like in the backend, any other checkmate counts too.
 */
export function LeagueBoard({
  puzzle,
  onMiss,
  onSolved,
  fx,
  onHint,
  quick = false,
  reward,
}: Props) {
  const [line, setLine] = useState<string[]>([])
  const [phase, setPhase] = useState<Phase>('waiting')
  /** 0 = none, 1 = the piece, 2 = the move. */
  const [hint, setHint] = useState<0 | 1 | 2>(0)
  const [pending, setPending] = useState<{ from: Square; to: Square } | null>(null)
  /** Solved by mate: the king is in pieces. */
  const [fallen, setFallen] = useState(false)
  const counts = useRef({ misses: 0, hintsUsed: 0, started: 0 })
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])

  const later = useCallback((ms: number, run: () => void) => {
    timers.current.push(setTimeout(run, ms))
  }, [])

  useEffect(() => {
    const list = timers.current
    counts.current.started = Date.now()
    later(quick ? QUICK_TRIGGER_MS : TRIGGER_MS, () => {
      setLine([puzzle.moves[0]])
      setPhase('solving')
    })
    return () => list.forEach(clearTimeout)
  }, [puzzle, later, quick])

  const chess = positionAfter(puzzle.fen, line)
  const turn = toSide(chess.turn())
  const me = puzzle.fen.split(' ')[1] === 'w' ? 'black' : 'white'
  const last = line.at(-1)

  function commit(uci: string) {
    if (phase !== 'solving') return
    const next = [...line, uci]
    const mate = positionAfter(puzzle.fen, next).isCheckmate()
    const target = squares(uci)[1]
    setLine(next)
    setHint(0)
    if (uci !== puzzle.moves[line.length] && !mate) {
      counts.current.misses++
      setPhase('wrong')
      fx.current?.wrong(target, me)
      onMiss(ownMoves(next), effortOf(counts.current))
      if (!quick)
        later(WRONG_MS, () => {
          setLine(line)
          setPhase('solving')
        })
      return
    }
    const taken = chess.get(target)
    fx.current?.hit(target, me, taken && { type: taken.type, color: toSide(taken.color) })
    if (taken) play('capture')
    if (mate) {
      const king = chess.findPiece({ type: 'k', color: chess.turn() === 'w' ? 'b' : 'w' })[0]
      fx.current?.hit(king, me, { type: 'k', color: me === 'white' ? 'black' : 'white' }, 2.4)
      play('mate')
    }
    if (mate || next.length >= puzzle.moves.length) {
      setPhase('solved')
      setFallen(mate)
      onSolved(ownMoves(next), effortOf(counts.current), mate)
    } else {
      setPhase('waiting')
      later(REPLY_MS, () => {
        setLine([...next, puzzle.moves[next.length]])
        setPhase('solving')
      })
    }
  }

  function handleMove(from: Square, to: Square) {
    if (needsPromotion(chess, from, to)) setPending({ from, to })
    else commit(`${from}${to}`)
  }

  function askHint() {
    if (phase !== 'solving' || hint === 2) return
    counts.current.hintsUsed++
    setHint(hint === 0 ? 1 : 2)
    onHint?.()
  }

  const shapes: DrawShape[] = []
  if (phase === 'wrong' && last) {
    const [orig, dest] = squares(last)
    shapes.push({ orig, dest, brush: 'red' })
    if (quick) {
      const [from, to] = squares(puzzle.moves[line.length - 1])
      shapes.push({ orig: from, dest: to, brush: 'green' })
    }
  } else if (hint > 0 && phase === 'solving') {
    const [orig, dest] = squares(puzzle.moves[line.length])
    shapes.push(hint === 1 ? { orig, brush: 'green' } : { orig, dest, brush: 'green' })
  }

  let text = `${me === 'white' ? 'Weiß' : 'Schwarz'} am Zug. Finde den besten Zug.`
  if (phase === 'solved') text = `Richtig! ${reward ?? ''}`
  else if (phase === 'wrong')
    text = quick ? 'Daneben. Grün war richtig.' : 'Das ist es nicht. Versuch es noch mal.'
  else if (hint === 1) text = 'Diese Figur zieht.'
  else if (hint === 2) text = 'Das ist der Zug.'
  else if (line.length > 1) text = 'Richtig, weiter!'

  return (
    <div className="league-puzzle">
      <div
        className="play-board puzzle-board"
        data-fallen={fallen ? (me === 'white' ? 'black' : 'white') : undefined}
      >
        <ChessBoard
          key={pending ? 'promoting' : 'board'}
          fen={chess.fen()}
          orientation={me}
          turnColor={turn}
          // Never undefined: chessground binds input only to boards created interactive.
          dests={phase === 'solving' && !pending ? legalDests(chess) : new Map()}
          lastMove={last ? squares(last) : undefined}
          inCheck={chess.inCheck()}
          onMove={handleMove}
          shapes={shapes}
        />
        {pending && (
          <PromotionPicker
            square={pending.to}
            color={me}
            orientation={me}
            onPick={(piece) => {
              setPending(null)
              commit(`${pending.from}${pending.to}${piece}`)
            }}
            onCancel={() => setPending(null)}
          />
        )}
      </div>
      <div className={`league-task league-task-${phase}`}>
        <p aria-live="polite">{text}</p>
        {onHint && (
          <button onClick={askHint} disabled={phase !== 'solving' || hint === 2}>
            {hint === 0 ? 'Tipp' : 'Zug zeigen'}
          </button>
        )}
      </div>
    </div>
  )
}
