import { useCallback, useEffect, useRef, useState } from 'react'
import { api, apiMode } from '../api/client.ts'
import { AUTO_IMPORT_INTERVAL_MS, AUTO_IMPORT_MIN_GAP_MS, importRecentGames } from './autoImport.ts'

export interface AutoImportState {
  /** Increases whenever new games arrived; use it to reload lists. */
  revision: number
  /** Number of games from the latest import that brought new ones, until dismissed. */
  newGames: number
  dismiss: () => void
}

/**
 * Imports finished games of `username` in the background: on start, every few minutes
 * and when the window gets focus again. Only with the real backend (fixtures cannot import).
 * Failures stay in the console; the app keeps working with the games it has.
 */
export function useAutoImport(username: string | undefined): AutoImportState {
  const [revision, setRevision] = useState(0)
  const [newGames, setNewGames] = useState(0)
  const running = useRef(false)
  const lastRun = useRef(0)

  useEffect(() => {
    if (apiMode !== 'api' || !username) return
    const user = username
    let cancelled = false

    async function check(force: boolean) {
      if (running.current) return
      if (!force && Date.now() - lastRun.current < AUTO_IMPORT_MIN_GAP_MS) return
      running.current = true
      lastRun.current = Date.now()
      try {
        const count = await importRecentGames(api, user)
        if (count > 0 && !cancelled) {
          setNewGames(count)
          setRevision((r) => r + 1)
        }
      } catch (error) {
        console.warn('Automatischer Import fehlgeschlagen:', error)
      } finally {
        running.current = false
      }
    }

    void check(true)
    const timer = setInterval(() => void check(true), AUTO_IMPORT_INTERVAL_MS)
    const onFocus = () => void check(false)
    window.addEventListener('focus', onFocus)
    return () => {
      cancelled = true
      clearInterval(timer)
      window.removeEventListener('focus', onFocus)
    }
  }, [username])

  const dismiss = useCallback(() => setNewGames(0), [])
  return { revision, newGames, dismiss }
}
