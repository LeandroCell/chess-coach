import { useImperativeHandle, useRef, type ReactNode, type Ref } from 'react'
import { BoardFx } from './boardFx.ts'

/** The glow around the board grows with the run of clean puzzles. */
const heat = (run: number) => [3, 5, 10, 20].filter((n) => run >= n).length

interface Props {
  run: number
  children: ReactNode
  ref: Ref<BoardFx>
}

/** Where the puzzle board lies: glow behind it, hits above it. Stays while puzzles change. */
export function BoardStage({ run, children, ref }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useImperativeHandle(ref, () => new BoardFx(canvas.current!), [])
  return (
    <div className="league-stage" data-heat={heat(run)}>
      {children}
      <canvas ref={canvas} className="league-fx" aria-hidden />
    </div>
  )
}
