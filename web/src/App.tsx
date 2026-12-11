import { useEffect, useState } from 'react'
import { BoardTab } from './coach/BoardTab.tsx'
import { GameList } from './games/GameList.tsx'
import { GameReplay } from './games/GameReplay.tsx'
import { PuzzlePage } from './puzzles/PuzzlePage.tsx'
import { useAutoImport } from './games/useAutoImport.ts'
import { AchievementsPage } from './stats/AchievementsPage.tsx'
import { myUsername } from './settings/settings.ts'
import { SettingsPage } from './settings/SettingsPage.tsx'
import { setSpeechVolume, stopSpeaking } from './explain/speech.ts'
import { useSettings } from './settings/useSettings.ts'

/** Main tabs; settings always stay last (far right). */
const VIEWS = [
  { id: 'games', label: 'Meine Partien' },
  { id: 'board', label: 'Freies Brett' },
  { id: 'puzzles', label: 'Puzzles' },
  { id: 'achievements', label: 'Errungenschaften' },
  { id: 'settings', label: '⚙ Einstellungen' },
] as const

type View = (typeof VIEWS)[number]['id']

const NOTICE_MS = 6000

export default function App() {
  const [view, setView] = useState<View>('games')
  /** Game shown in the replay; null = the list. */
  const [openGame, setOpenGame] = useState<string | null>(null)
  const { settings } = useSettings()
  useEffect(() => setSpeechVolume(settings.speechVolume), [settings.speechVolume])
  // Leaving a page (other tab, back to the list) ends whatever the voice was saying.
  useEffect(() => stopSpeaking(), [view, openGame])
  useEffect(() => {
    const onHide = () => document.hidden && stopSpeaking()
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [])
  const imports = useAutoImport(myUsername(settings), {
    enabled: settings.autoImport,
    intervalMinutes: settings.autoImportMinutes,
  })
  const { newGames, dismiss } = imports

  useEffect(() => {
    if (newGames === 0) return
    const timer = setTimeout(dismiss, NOTICE_MS)
    return () => clearTimeout(timer)
  }, [newGames, dismiss])

  function show(id: View) {
    setView(id)
    setOpenGame(null)
  }

  return (
    <main>
      <header className="app-header">
        <h1 className="wordmark">
          <span className="wordmark-knight" aria-hidden>
            ♞
          </span>
          Chess Coach
        </h1>
        <nav className="tabs">
          {VIEWS.map(({ id, label }) => (
            <button
              key={id}
              className={id === view ? 'tab tab-active' : 'tab'}
              aria-current={id === view ? 'page' : undefined}
              onClick={() => show(id)}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>

      {view === 'settings' ? (
        <SettingsPage imports={imports} />
      ) : view === 'achievements' ? (
        <AchievementsPage key={imports.revision} />
      ) : view === 'puzzles' ? (
        <PuzzlePage />
      ) : view === 'board' ? (
        <BoardTab />
      ) : openGame ? (
        <GameReplay gameId={openGame} onBack={() => setOpenGame(null)} />
      ) : (
        // New key after an import: the list loads again and shows the new games.
        <GameList key={imports.revision} onOpen={setOpenGame} />
      )}

      {newGames > 0 && (
        <button className="toast" onClick={() => show('games')}>
          {newGames === 1 ? '1 neue Partie' : `${newGames} neue Partien`} importiert
        </button>
      )}
    </main>
  )
}
