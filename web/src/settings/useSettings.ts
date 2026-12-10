import { createContext, useContext } from 'react'
import { DEFAULT_SETTINGS, type Settings } from './settings.ts'

export interface SettingsApi {
  settings: Settings
  update: (change: Partial<Settings>) => void
  reset: () => void
}

export const SettingsContext = createContext<SettingsApi>({
  settings: DEFAULT_SETTINGS,
  update: () => {},
  reset: () => {},
})

/** Current settings and how to change them (from SettingsProvider). */
export const useSettings = () => useContext(SettingsContext)
