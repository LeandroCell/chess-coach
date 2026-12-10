import { useState } from 'react'
import { PlayBoard } from '../board/PlayBoard.tsx'
import { CoachGame } from './CoachGame.tsx'

type Mode = 'coach' | 'free'

/** "Freies Brett": play the coach, or move both sides yourself. */
export function BoardTab() {
  const [mode, setMode] = useState<Mode>('coach')
  const modeSwitch = (
    <div className="mode-switch">
      <div className="segmented" role="group" aria-label="Spielart">
        {(
          [
            ['coach', 'Gegen den Coach'],
            ['free', 'Freies Spiel'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            className={id === mode ? 'active' : undefined}
            aria-pressed={id === mode}
            onClick={() => setMode(id)}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  )
  return mode === 'coach' ? (
    <CoachGame modeSwitch={modeSwitch} />
  ) : (
    <PlayBoard modeSwitch={modeSwitch} />
  )
}
