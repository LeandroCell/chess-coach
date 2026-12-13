import { useCallback, useEffect, useRef, useState } from 'react'
import { api, apiMode } from '../api/client.ts'
import { AUTO_IMPORT_MIN_GAP_MS, importRecentGames } from './autoImport.ts'

export interface AutoImportState {
  /** Increases whenever new games arrived; use it to reload lists. */
  revision: number
  /** Number of games from the latest import that brought new ones, until dismissed. */
  newGames: number
  dismiss: () => void
  /** Whether imports can run at all (real backend and a username). */
  available: boolean
  running: boolean
  lastCheck: { at: Date; newGames: number; error?: string } | null
  /** Check right away, e.g. from the settings page. */
  checkNow: () => void
  /** Import every month of the account, not only the current one. */
  importAll: () => void
}

/**
 * Imports finished games of `username` in the background: on start, every
 * `intervalMinutes` and when the window gets focus again. Only with the real
 * backend (fixtures cannot import). Failures are kept in `lastCheck`; the app
 * keeps working with the games it has.
 */
export function useAutoImport(
  username: string | null,
  options: { enabled: boolean; intervalMinutes: number },
): AutoImportState {
  const [revision, setRevision] = useState(0)
  const [newGames, setNewGames] = useState(0)
  const [running, setRunning] = useState(false)
  const [lastCheck, setLastCheck] = useState<AutoImportState['lastCheck']>(null)
  const busy = useRef(false)
  const lastRun = useRef(0)
  const available = apiMode === 'api' && !!username

  const check = useCallback(
    async (force: boolean, all = false) => {
      if (!available || !username || busy.current) return
      if (!force && Date.now() - lastRun.current < AUTO_IMPORT_MIN_GAP_MS) return
      busy.current = true
      lastRun.current = Date.now()
      setRunning(true)
      try {
        const count = await importRecentGames(api, username, { all })
        setLastCheck({ at: new Date(), newGames: count })
        if (count > 0) {
          setNewGames(count)
          setRevision((r) => r + 1)
        }
      } catch (error) {
        setLastCheck({
          at: new Date(),
          newGames: 0,
          error: error instanceof Error ? error.message : String(error),
        })
      } finally {
        busy.current = false
        setRunning(false)
      }
    },
    [available, username],
  )

  useEffect(() => {
    if (!options.enabled) return
    const first = setTimeout(() => void check(false), 0)
    const timer = setInterval(() => void check(true), options.intervalMinutes * 60_000)
    const onFocus = () => void check(false)
    window.addEventListener('focus', onFocus)
    return () => {
      clearTimeout(first)
      clearInterval(timer)
      window.removeEventListener('focus', onFocus)
    }
  }, [check, options.enabled, options.intervalMinutes])

  const dismiss = useCallback(() => setNewGames(0), [])
  const checkNow = useCallback(() => void check(true), [check])
  const importAll = useCallback(() => void check(true, true), [check])
  return { revision, newGames, dismiss, available, running, lastCheck, checkNow, importAll }
}
