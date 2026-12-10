import { useEffect, useState } from 'react'
import { api, errorMessage } from '../api/client.ts'
import type { GameSummary } from '../api/schema.gen.ts'

/** The backend allows at most 200 games per page. */
const PAGE_SIZE = 200

export type AllGames =
  { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; games: GameSummary[] }

/** Every imported game, page by page, for statistics over the whole history. */
export function useAllGames(): AllGames {
  const [state, setState] = useState<AllGames>({ kind: 'loading' })

  useEffect(() => {
    let cancelled = false
    async function load() {
      const games: GameSummary[] = []
      for (;;) {
        const { data, error } = await api
          .GET('/api/games', { params: { query: { limit: PAGE_SIZE, offset: games.length } } })
          .catch(() => ({ data: undefined, error: { detail: 'Server nicht erreichbar' } }))
        if (cancelled) return
        if (!data) {
          setState({ kind: 'error', message: errorMessage(error) })
          return
        }
        games.push(...data.items)
        if (data.items.length === 0 || games.length >= data.total) break
      }
      setState({ kind: 'ready', games })
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [])

  return state
}
