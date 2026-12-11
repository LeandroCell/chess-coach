import { Chessground } from '@lichess-org/chessground'
import '@lichess-org/chessground/assets/chessground.base.css'
import '@lichess-org/chessground/assets/chessground.brown.css'
import '@lichess-org/chessground/assets/chessground.cburnett.css'
import './pieces/pieces.gen.css'
import './board.css'
import type { Api } from '@lichess-org/chessground/api'
import type { Config } from '@lichess-org/chessground/config'
import type { DrawShape } from '@lichess-org/chessground/draw'
import type { Square } from 'chess.js'
import { useEffect, useRef } from 'react'
import { useSettings } from '../settings/useSettings.ts'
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
  /** Arrows and circles drawn by the app, e.g. a hint. */
  shapes?: DrawShape[]
  /** Any piece of either colour may go to any square (free board without rules). */
  free?: boolean
  /**
   * This side may queue a move while the other side is to move (premove). It is
   * played as soon as this side is to move and the move is legal.
   */
  premove?: Side
  /** Change it to drop a queued premove (new game, take-back). */
  premoveReset?: number
}

/**
 * Thin React wrapper around chessground (the lichess board), styled by the user settings.
 * chessground draws coordinates only when it is created, so the board is rebuilt
 * when that setting changes; everything else is pushed with `api.set`.
 */
export function ChessBoard(props: ChessBoardProps) {
  const { settings } = useSettings()
  return <Board key={settings.coordinates ? 'coords' : 'plain'} {...props} />
}

function Board({
  fen,
  orientation,
  turnColor,
  dests,
  lastMove,
  inCheck,
  onMove,
  shapes,
  free = false,
  premove,
  premoveReset = 0,
}: ChessBoardProps) {
  const { settings } = useSettings()
  const elementRef = useRef<HTMLDivElement>(null)
  const apiRef = useRef<Api | null>(null)
  // Keep the latest callback without recreating the board on every render.
  const onMoveRef = useRef(onMove)
  useEffect(() => {
    onMoveRef.current = onMove
  }, [onMove])

  const config: Config = {
    fen,
    orientation,
    turnColor,
    lastMove,
    check: inCheck ? turnColor : false,
    viewOnly: dests === undefined && !free,
    movable: free
      ? { free: true, color: 'both', dests: undefined, showDests: false }
      : {
          free: false,
          color: premove ?? (dests ? turnColor : undefined),
          dests,
          showDests: settings.showDests,
        },
    premovable: { enabled: premove !== undefined, showDests: settings.showDests },
    animation: { enabled: settings.animationMs > 0, duration: settings.animationMs },
    highlight: { lastMove: settings.highlightLastMove, check: true },
    drawable: { autoShapes: shapes ?? [] },
  }
  // Latest config for the creation effect, which runs only once per mount.
  const configRef = useRef(config)
  useEffect(() => {
    configRef.current = config
  })

  useEffect(() => {
    if (!elementRef.current) return
    const api = Chessground(elementRef.current, {
      ...configRef.current,
      coordinates: settings.coordinates,
      movable: {
        ...configRef.current.movable,
        events: { after: (from, to) => onMoveRef.current?.(from as Square, to as Square) },
      },
      draggable: { showGhost: true },
    })
    apiRef.current = api
    // chessground caches where the board is on the page. When the layout moves
    // the board without resizing the window (e.g. the coach chat column appears
    // on the left), clicks and drags would land on the wrong squares. Measure
    // again on every press (capture phase runs before chessground's handlers)
    // and redraw when the board's own size changes.
    const element = elementRef.current
    const remeasure = () => api.state.dom.bounds.clear()
    const presses = ['mousedown', 'touchstart'] as const
    for (const type of presses)
      element.addEventListener(type, remeasure, { capture: true, passive: true })
    const resize = new ResizeObserver(() => api.redrawAll())
    resize.observe(element)
    return () => {
      for (const type of presses) element.removeEventListener(type, remeasure, { capture: true })
      resize.disconnect()
      api.destroy()
      apiRef.current = null
    }
    // settings.coordinates is fixed per mount (see the key in ChessBoard).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const resetRef = useRef(premoveReset)
  useEffect(() => {
    const api = apiRef.current
    if (!api) return
    if (resetRef.current !== premoveReset || premove === undefined) api.cancelPremove()
    resetRef.current = premoveReset
    api.set(configRef.current)
    // Our turn again: play the queued move if it is legal now (chessground checks dests).
    if (premove !== undefined && turnColor === premove) api.playPremove()
  }, [
    fen,
    shapes,
    orientation,
    turnColor,
    dests,
    lastMove,
    inCheck,
    free,
    premove,
    premoveReset,
    settings.showDests,
    settings.animationMs,
    settings.highlightLastMove,
  ])

  return <div ref={elementRef} className="chess-board" />
}
