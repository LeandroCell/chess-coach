import { useEffect, useState } from 'react'
import { PlayBoard } from './board/PlayBoard.tsx'
import { GameList } from './games/GameList.tsx'
import { GameReplay } from './games/GameReplay.tsx'
import { useAutoImport } from './games/useAutoImport.ts'

const VIEWS = [
  { id: 'games', label: 'Meine Partien' },
  { id: 'board', label: 'Freies Brett' },
] as const

type View = (typeof VIEWS)[number]['id']

const NOTICE_MS = 6000

export default function App() {
  const [view, setView] = useState<View>('games')
  /** Game shown in the replay; null = the list. */
  const [openGame, setOpenGame] = useState<string | null>(null)
  const imports = useAutoImport(import.meta.env.VITE_CHESSCOM_USERNAME)
  const { newGames, dismiss } = imports

  useEffect(() => {
    if (newGames === 0) return
    const timer = setTimeout(dismiss, NOTICE_MS)
    return () => clearTimeout(timer)
  }, [newGames, dismiss])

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
              onClick={() => {
                setView(id)
                setOpenGame(null)
              }}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>

      {/* New key after an import: the list loads again and shows the new games. */}
      {view === 'board' ? (
        <PlayBoard />
      ) : openGame ? (
        <GameReplay gameId={openGame} onBack={() => setOpenGame(null)} />
      ) : (
        <GameList key={imports.revision} onOpen={setOpenGame} />
      )}

      {newGames > 0 && (
        <button className="toast" onClick={() => setView('games')}>
          {newGames === 1 ? '1 neue Partie' : `${newGames} neue Partien`} importiert
        </button>
      )}
    </main>
  )
}
