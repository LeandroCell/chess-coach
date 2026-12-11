import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  accentColor,
  boardTheme,
  DEFAULT_SETTINGS,
  parseSettings,
  STORAGE_KEY,
  type Settings,
} from './settings.ts'
import { SettingsContext } from './useSettings.ts'
import './backdrops.css'

function load(): Settings {
  try {
    return parseSettings(localStorage.getItem(STORAGE_KEY))
  } catch {
    return DEFAULT_SETTINGS // storage blocked: settings just aren't remembered
  }
}

/** Holds the settings, saves every change and applies the look to the page. */
export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState(load)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
    } catch {
      // ignore: see load()
    }

    const root = document.documentElement
    const theme = boardTheme(settings.boardTheme)
    root.style.setProperty('--board-light', theme.light)
    root.style.setProperty('--board-dark', theme.dark)
    root.style.setProperty('--coord-scale', String(settings.coordScale))
    root.style.setProperty('--accent', accentColor(settings.accent))
    root.style.colorScheme = settings.appTheme === 'system' ? 'light dark' : settings.appTheme
    root.dataset.pieces = settings.pieceSet
    root.dataset.backdrop = settings.backdrop
  }, [settings])

  const update = useCallback(
    (change: Partial<Settings>) => setSettings((current) => ({ ...current, ...change })),
    [],
  )
  const reset = useCallback(() => setSettings(DEFAULT_SETTINGS), [])
  const api = useMemo(() => ({ settings, update, reset }), [settings, update, reset])

  return <SettingsContext.Provider value={api}>{children}</SettingsContext.Provider>
}
