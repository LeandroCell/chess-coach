import type { DrawShape } from '@lichess-org/chessground/draw'
import type { Key } from '@lichess-org/chessground/types'
import { Chess, type Square } from 'chess.js'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { legalDests, needsPromotion, type PromotionPiece } from '../board/game.ts'
import { evaluatePosition } from './evaluate.ts'
import {
  isSolved,
  judgeTry,
  knownWin,
  moverWin,
  verdictText,
  type RetrySpot,
  type Verdict,
} from './retry.ts'

type Phase = 'trying' | 'checking' | 'solved' | 'revealed'
export interface Feedback {
  verdict: Verdict | 'error'
  text: string
  uci?: string
}

/** How long a wrong try stays on the board before the position is set back. */
const SHOW_WRONG_MS = 900

const squares = (uci: string) => [uci.slice(0, 2) as Key, uci.slice(2, 4) as Key] as const

/** State of retry mode over a list of mistakes; the board shows `fen`. */
export function useRetry(spots: readonly RetrySpot[], fmt: (san: string) => string) {
  const [index, setIndex] = useState(0)
  const [phase, setPhase] = useState<Phase>('trying')
  const [fen, setFen] = useState(spots[0]?.fen ?? '')
  const [lastMove, setLastMove] = useState<[Square, Square] | undefined>()
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [hint, setHint] = useState(0)
  const [pending, setPending] = useState<{ from: Square; to: Square } | null>(null)
  const [solvedPlies, setSolvedPlies] = useState<ReadonlySet<number>>(new Set())
  const token = useRef(0)
  const spot = spots[index] as RetrySpot | undefined

  const goTo = useCallback(
    (i: number) => {
      token.current++
      setIndex(i)
      setPhase('trying')
      setFen(spots[i]?.fen ?? '')
      setLastMove(undefined)
      setFeedback(null)
      setHint(0)
      setPending(null)
    },
    [spots],
  )
  useEffect(() => () => void token.current++, [])

  // No spot yet (analysis still loading): the start position, never shown.
  const chess = useMemo(() => (fen ? new Chess(fen) : new Chess()), [fen])

  async function commit(from: Square, to: Square, promotion?: PromotionPiece) {
    if (!spot || phase !== 'trying') return
    const board = new Chess(spot.fen)
    let move
    try {
      move = board.move({ from, to, promotion })
    } catch {
      return
    }
    const uci = move.from + move.to + (move.promotion ?? '')
    const mine = ++token.current
    setFen(board.fen())
    setLastMove([move.from, move.to])
    setPhase('checking')
    setFeedback(null)
    let win = knownWin(spot, uci)
    if (win === undefined && uci !== spot.best.uci && uci !== spot.played.uci) {
      try {
        win = moverWin((await evaluatePosition(board.fen())).winPercent, spot.color)
      } catch (e) {
        if (mine !== token.current) return
        setFeedback({ verdict: 'error', text: (e as Error).message })
        setFen(spot.fen)
        setLastMove(undefined)
        return setPhase('trying')
      }
    }
    if (mine !== token.current) return
    const { verdict } = judgeTry(spot, uci, win ?? 0)
    const text = verdictText(verdict, spot, move.san, fmt)
    if (isSolved(verdict)) {
      setPhase('solved')
      setFeedback({ verdict, text })
      setSolvedPlies((s) => new Set(s).add(spot.ply))
      return
    }
    setFeedback({ verdict, text, uci })
    setTimeout(() => {
      if (mine !== token.current) return
      setFen(spot.fen)
      setLastMove(undefined)
      setPhase('trying')
    }, SHOW_WRONG_MS)
  }

  function move(from: Square, to: Square) {
    if (needsPromotion(chess, from, to)) setPending({ from, to })
    else void commit(from, to)
  }

  function promote(piece: PromotionPiece) {
    if (!pending) return
    setPending(null)
    void commit(pending.from, pending.to, piece)
  }

  function reveal() {
    if (!spot) return
    token.current++
    setFen(spot.fen)
    setLastMove(undefined)
    setPhase('revealed')
    setFeedback({ verdict: 'best', text: `Stockfish spielt hier ${fmt(spot.best.san)}.` })
  }

  const shapes: DrawShape[] = []
  if (spot) {
    if (phase === 'revealed' || phase === 'solved') {
      const [o, d] = squares(spot.best.uci)
      if (phase === 'revealed') shapes.push({ orig: o, dest: d, brush: 'green' })
    } else if (feedback?.uci) {
      const [o, d] = squares(feedback.uci)
      shapes.push({ orig: o, dest: d, brush: 'red' })
    } else if (hint > 0) {
      const [o, d] = squares(spot.best.uci)
      shapes.push(hint === 1 ? { orig: o, brush: 'green' } : { orig: o, dest: d, brush: 'green' })
    }
  }

  return {
    spot,
    index,
    phase,
    fen,
    lastMove,
    feedback,
    hint,
    pending,
    solvedPlies,
    shapes,
    turn: chess.turn() === 'w' ? ('white' as const) : ('black' as const),
    inCheck: chess.inCheck(),
    // Never undefined while trying: chessground binds input only to boards created interactive.
    dests: phase === 'trying' && !pending ? legalDests(chess) : new Map<Square, Square[]>(),
    move,
    promote,
    cancelPromotion: () => setPending(null),
    nextHint: () => setHint((h) => Math.min(2, h + 1)),
    reveal,
    goTo,
  }
}

export type Retry = ReturnType<typeof useRetry>
