import { useEffect, useState } from 'react'
import { api, apiMode } from '../api/client.ts'
import type { GameAnalysis } from '../api/schema.gen.ts'

/** How often the analysis progress is asked for while Stockfish works. */
const POLL_MS = 1500

/**
 * - running: Stockfish is working on the game (`done` of `total` half-moves)
 * - missing: no analysis and none can be started (fixtures mode, no engine, failed)
 */
export type AnalysisLoad =
  | { kind: 'loading' }
  | { kind: 'running'; done: number; total: number | null }
  | { kind: 'missing'; reason?: string }
  | { kind: 'ready'; analysis: GameAnalysis }

/**
 * Full Stockfish analysis of a game. Opening a game is enough: if the backend has
 * no analysis yet, it is requested right away and its progress polled until done.
 * `plyCount` guards against an analysis that does not belong to the loaded moves.
 */
export function useAnalysis(gameId: string, plyCount: number): AnalysisLoad {
  const [load, setLoad] = useState<AnalysisLoad>({ kind: 'loading' })

  useEffect(() => {
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const path = { params: { path: { gameId } } }

    async function fetchResult(): Promise<boolean> {
      const { data } = await api.GET('/api/games/{gameId}/analysis', path)
      if (cancelled) return true
      if (data && data.moves.length === plyCount) {
        setLoad({ kind: 'ready', analysis: data })
        return true
      }
      return false
    }

    async function poll() {
      const { data } = await api.GET('/api/games/{gameId}/analysis/status', path)
      if (cancelled) return
      if (!data) return setLoad({ kind: 'missing', reason: 'Analysestatus nicht abrufbar' })
      if (data.status === 'done') {
        if (!(await fetchResult()))
          setLoad({ kind: 'missing', reason: 'Analyse passt nicht zur Partie' })
        return
      }
      if (data.status === 'failed' || data.status === 'none') {
        return setLoad({ kind: 'missing', reason: data.error ?? 'Analyse fehlgeschlagen' })
      }
      setLoad({ kind: 'running', done: data.pliesDone ?? 0, total: data.pliesTotal })
      timer = setTimeout(() => void poll(), POLL_MS)
    }

    async function start() {
      try {
        if (await fetchResult()) return
        // The fixtures answer every game with the same example analysis: nothing to start.
        if (apiMode !== 'api') return setLoad({ kind: 'missing' })
        const { data, response } = await api.POST('/api/games/{gameId}/analysis', path)
        if (cancelled) return
        if (!data) {
          return setLoad({
            kind: 'missing',
            reason:
              response.status === 503
                ? 'Im Backend ist keine Engine eingerichtet (Stockfish-Pfad in backend/.env)'
                : 'Analyse konnte nicht gestartet werden',
          })
        }
        await poll()
      } catch {
        if (!cancelled) setLoad({ kind: 'missing', reason: 'Backend nicht erreichbar' })
      }
    }

    void start()
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [gameId, plyCount])

  return load
}
