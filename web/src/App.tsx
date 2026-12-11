import { useEffect, useState } from 'react'
import { BoardTab } from './coach/BoardTab.tsx'
import { DashboardPage } from './dashboard/DashboardPage.tsx'
import type { PuzzleStart } from './puzzles/puzzle.ts'
import { GameList } from './games/GameList.tsx'
import { GameReplay } from './games/GameReplay.tsx'
import { PuzzlePage } from './puzzles/PuzzlePage.tsx'
import { useAutoImport } from './games/useAutoImport.ts'
import { AchievementsPage } from './stats/AchievementsPage.tsx'
import { SettingsPage } from './settings/SettingsPage.tsx'
import { setSpeechVoice, setSpeechVolume, stopSpeaking } from './explain/speech.ts'
import { useSettings } from './settings/useSettings.ts'
import { useMe } from './games/useMe.ts'

/** Main tabs; settings always stay last (far right). */
const VIEWS = [
  { id: 'today', label: 'Heute' },
  { id: 'games', label: 'Meine Partien' },
  { id: 'board', label: 'Freies Brett' },
  { id: 'puzzles', label: 'Puzzles' },
  { id: 'achievements', label: 'Errungenschaften' },
  { id: 'settings', label: '⚙ Einstellungen' },
] as const

type View = (typeof VIEWS)[number]['id']

const NOTICE_MS = 6000

export default function App() {
  const [view, setView] = useState<View>('today')
  /** Game shown in the replay; null = the list. */
  const [openGame, setOpenGame] = useState<string | null>(null)
  /** Training the puzzle page starts with (from the daily plan); null = its default. */
  const [puzzleStart, setPuzzleStart] = useState<PuzzleStart | null>(null)
  const { settings } = useSettings()
  useEffect(() => setSpeechVolume(settings.speechVolume), [settings.speechVolume])
  useEffect(() => setSpeechVoice(settings.coachVoice), [settings.coachVoice])
  // Leaving a page (other tab, back to the list) ends whatever the voice was saying.
  useEffect(() => stopSpeaking(), [view, openGame])
  useEffect(() => {
    const onHide = () => document.hidden && stopSpeaking()
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [])
  const me = useMe()
  // Wait for the name check, so a misspelt setting never starts an import.
  const imports = useAutoImport(me.ready ? me.name : null, {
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
    setPuzzleStart(null)
  }

  function train(start: PuzzleStart) {
    show('puzzles')
    setPuzzleStart(start)
  }

  /** Buttons on the start page and the trophy room: train a motif, open a game. */
  const actions = {
    onTrain: train,
    onOpenGame: (gameId: string) => {
      show('games')
      setOpenGame(gameId)
    },
  }

  return (
    <main>
      <header className="app-header">
        <h1 className="wordmark">
          <button className="wordmark-home" onClick={() => show('today')} title="Zur Startseite">
            <span className="wordmark-knight" aria-hidden>
              ♞
            </span>
            Chess Coach
          </button>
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
        <AchievementsPage key={imports.revision} actions={actions} />
      ) : view === 'puzzles' ? (
        // New key per start: the page opens with that training.
        <PuzzlePage
          key={puzzleStart ? `${puzzleStart.source}:${puzzleStart.theme ?? ''}` : 'default'}
          start={puzzleStart}
        />
      ) : view === 'today' ? (
        <DashboardPage actions={actions} />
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
