import { useState } from 'react'
import { PlayBoard } from '../board/PlayBoard.tsx'
import { CoachGame } from './CoachGame.tsx'

type Mode = 'coach' | 'bots' | 'free'

/** "Freies Brett": play the coach, one of the bots, or move both sides yourself. */
export function BoardTab() {
  const [mode, setMode] = useState<Mode>('coach')
  const modeSwitch = (
    <div className="mode-switch">
      <div className="segmented" role="group" aria-label="Spielart">
        {(
          [
            ['coach', 'Coach'],
            ['bots', 'Bots'],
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
  if (mode === 'free') return <PlayBoard modeSwitch={modeSwitch} />
  // key: switching between coach and bots starts fresh.
  return <CoachGame key={mode} variant={mode} modeSwitch={modeSwitch} />
}
