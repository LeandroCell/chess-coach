import { useEffect, useState } from 'react'
import { api } from '../api/client.ts'
import type { GameSummary } from '../api/schema.gen.ts'
import { myUsername } from '../settings/settings.ts'
import { useSettings } from '../settings/useSettings.ts'
import { homePlayer, nameMismatch } from './gameList.ts'

// Who "me" is, for every page: the configured Chess.com name checked against
// the imported games (see homePlayer). Settings live in the browser, per site
// address, so the Vercel page can carry a different or misspelt name than
// localhost; the games in the backend are the same everywhere.

/** Enough games to tell who the user is. */
const SAMPLE = 100

let cached: Promise<readonly GameSummary[]> | null = null
/** The sample once loaded, so later pages know the answer on their first render. */
let known: readonly GameSummary[] | null = null

function loadSample(): Promise<readonly GameSummary[]> {
  cached ??= api
    .GET('/api/games', { params: { query: { limit: SAMPLE } } })
    .then(({ data }) => {
      const games = data?.items ?? []
      // No games yet (first import still running): ask again next time.
      if (games.length === 0) cached = null
      else known = games
      return games
    })
    .catch(() => {
      cached = null
      return []
    })
  return cached
}

export interface Me {
  /** Name to use for the user's games, profile and import; null if unknown. */
  name: string | null
  /** Configured name that appears in no game, and the name found instead. */
  mismatch: { configured: string; found: string } | null
  /** False until the games were checked; `name` is only a guess before that. */
  ready: boolean
}

export function useMe(): Me {
  const { settings } = useSettings()
  const configured = myUsername(settings)
  const [games, setGames] = useState<readonly GameSummary[] | null>(known)

  useEffect(() => {
    if (known) return
    let live = true
    void loadSample().then((g) => live && setGames(g))
    return () => {
      live = false
    }
  }, [])

  // Until the games are there, the configured name is the best guess.
  if (!games) return { name: configured, mismatch: null, ready: false }
  return {
    name: homePlayer(games, configured ?? undefined),
    mismatch: nameMismatch(games, configured),
    ready: true,
  }
}
