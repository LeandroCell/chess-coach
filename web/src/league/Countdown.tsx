import { useEffect, useState } from 'react'
import { play } from './march/sound.ts'

const STEP_MS = 700

/** 3, 2, 1 on an empty board, then `onGo`. */
export function Countdown({ onGo }: { onGo: () => void }) {
  const [left, setLeft] = useState(3)
  useEffect(() => {
    play(left > 0 ? 'tick' : 'go')
    const timer = setTimeout(() => (left > 1 ? setLeft(left - 1) : onGo()), STEP_MS)
    return () => clearTimeout(timer)
  }, [left, onGo])
  return (
    <div className="league-blank">
      <strong key={left}>{left}</strong>
    </div>
  )
}
