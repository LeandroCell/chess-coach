import { Chessground } from '@lichess-org/chessground'
import '@lichess-org/chessground/assets/chessground.base.css'
import '@lichess-org/chessground/assets/chessground.brown.css'
import '@lichess-org/chessground/assets/chessground.cburnett.css'
import './board.css'
import type { Api } from '@lichess-org/chessground/api'
import type { Config } from '@lichess-org/chessground/config'
import type { Square } from 'chess.js'
import { useEffect, useRef } from 'react'
import type { Side } from './game.ts'

export interface ChessBoardProps {
  fen: string
  orientation: Side
  turnColor: Side
  /** Legal moves per origin square. Omit for a board that only shows a position. */
  dests?: Map<Square, Square[]>
  lastMove?: [Square, Square]
  inCheck?: boolean
  onMove?: (from: Square, to: Square) => void
}

/**
 * Thin React wrapper around chessground (the lichess board).
 * chessground keeps its own DOM, so we create it once and push changes with `api.set`.
 */
export function ChessBoard({
  fen,
  orientation,
  turnColor,
  dests,
  lastMove,
  inCheck,
  onMove,
}: ChessBoardProps) {
  const elementRef = useRef<HTMLDivElement>(null)
  const apiRef = useRef<Api | null>(null)
  // Keep the latest callback without recreating the board on every render.
  const onMoveRef = useRef(onMove)
  useEffect(() => {
    onMoveRef.current = onMove
  }, [onMove])

  useEffect(() => {
    if (!elementRef.current) return
    const api = Chessground(elementRef.current, {
      movable: {
        free: false,
        events: { after: (from, to) => onMoveRef.current?.(from as Square, to as Square) },
      },
      draggable: { showGhost: true },
      premovable: { enabled: false },
    })
    apiRef.current = api
    return () => {
      api.destroy()
      apiRef.current = null
    }
  }, [])

  useEffect(() => {
    const config: Config = {
      fen,
      orientation,
      turnColor,
      lastMove,
      check: inCheck ? turnColor : false,
      viewOnly: dests === undefined,
      movable: { color: dests ? turnColor : undefined, dests },
    }
    apiRef.current?.set(config)
  }, [fen, orientation, turnColor, dests, lastMove, inCheck])

  return <div ref={elementRef} className="chess-board" />
}
