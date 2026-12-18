import { useEffect, useImperativeHandle, useRef, type Ref } from 'react'
import { LEAGUES } from './leagues.ts'
import { March } from './march/march.ts'

export type MarchHandle = Pick<March, 'hit' | 'miss' | 'promote'>

interface Props {
  league: number
  /** Enemies already beaten; only read when the march opens. */
  beaten: number
  ref: Ref<MarchHandle>
}

/** The march as a moving picture beside the board. */
export function MarchView({ league, beaten, ref }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const march = useRef<March | null>(null)
  const start = useRef(beaten)

  useEffect(() => {
    march.current = new March(canvas.current!, LEAGUES[league], league, start.current)
    return () => {
      march.current?.destroy()
      march.current = null
    }
  }, [league])

  useImperativeHandle(
    ref,
    () => ({
      hit: (run) => march.current?.hit(run),
      miss: () => march.current?.miss(),
      promote: () => march.current?.promote(),
    }),
    [],
  )

  return <canvas ref={canvas} className="league-march" aria-hidden />
}
