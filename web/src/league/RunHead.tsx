import { useState } from 'react'
import { setSoundOn, soundOn } from './march/sound.ts'

interface Props {
  title: string
  detail: string
  onExit: () => void
}

/** Line above the board: way back, what is played, sound. */
export function RunHead({ title, detail, onExit }: Props) {
  const [sound, setSound] = useState(soundOn)
  return (
    <header className="league-run-head">
      <button className="league-back" onClick={onExit}>
        Zur Übersicht
      </button>
      <h2>{title}</h2>
      <span>{detail}</span>
      <button
        className="league-back"
        aria-pressed={sound}
        onClick={() => {
          setSoundOn(!sound)
          setSound(!sound)
        }}
      >
        {sound ? 'Ton an' : 'Ton aus'}
      </button>
    </header>
  )
}
