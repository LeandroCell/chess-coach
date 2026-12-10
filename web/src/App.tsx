import { useState } from 'react'
import { PlayBoard } from './board/PlayBoard.tsx'
import { GameList } from './games/GameList.tsx'

const VIEWS = [
  { id: 'games', label: 'Meine Partien' },
  { id: 'board', label: 'Freies Brett' },
] as const

type View = (typeof VIEWS)[number]['id']

export default function App() {
  const [view, setView] = useState<View>('games')

  return (
    <main>
      <header className="app-header">
        <h1>Chess Coach</h1>
        <nav className="tabs">
          {VIEWS.map(({ id, label }) => (
            <button
              key={id}
              className={id === view ? 'tab tab-active' : 'tab'}
              aria-current={id === view ? 'page' : undefined}
              onClick={() => setView(id)}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>
      {view === 'games' ? <GameList /> : <PlayBoard />}
    </main>
  )
}
