import { useEffect, useState } from 'react'
import { api } from '../api/client.ts'
import type { GameAnalysis } from '../api/schema.gen.ts'

/** 'missing' = not analysed yet (409) or not available; the bar then stays neutral. */
export type AnalysisLoad =
  { kind: 'loading' } | { kind: 'missing' } | { kind: 'ready'; analysis: GameAnalysis }

/**
 * Finished Stockfish analysis of a game, if the backend has one.
 * `plyCount` guards against an analysis that does not belong to the loaded moves.
 */
export function useAnalysis(gameId: string, plyCount: number): AnalysisLoad {
  const [load, setLoad] = useState<AnalysisLoad>({ kind: 'loading' })

  useEffect(() => {
    let cancelled = false
    api
      .GET('/api/games/{gameId}/analysis', { params: { path: { gameId } } })
      .then(({ data }) => {
        if (cancelled) return
        setLoad(
          data && data.moves.length === plyCount
            ? { kind: 'ready', analysis: data }
            : { kind: 'missing' },
        )
      })
      .catch(() => !cancelled && setLoad({ kind: 'missing' }))
    return () => {
      cancelled = true
    }
  }, [gameId, plyCount])

  return load
}
