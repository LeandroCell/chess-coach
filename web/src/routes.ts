/**
 * One address per tab (issue #95): reload, back/forward, bookmarks and middle-click work.
 * Plain History API, no router library. On Vercel, web/vercel.json serves index.html for
 * these paths; Vite does that locally on its own.
 */

export const VIEW_PATHS = {
  today: '/',
  games: '/partien',
  board: '/freies-brett',
  puzzles: '/puzzles',
  league: '/liga',
  achievements: '/errungenschaften',
  settings: '/einstellungen',
} as const

export type View = keyof typeof VIEW_PATHS

export interface Route {
  view: View
  /** Game open in the replay (only with view 'games'); null = the list. */
  gameId: string | null
}

/** The address of a route, e.g. /partien/chesscom-live-123. */
export function pathFor({ view, gameId }: Route): string {
  if (view === 'games' && gameId) return `${VIEW_PATHS.games}/${encodeURIComponent(gameId)}`
  return VIEW_PATHS[view]
}

/** The route of an address; unknown addresses open the start page. */
export function parsePath(pathname: string): Route {
  const path = pathname.replace(/\/+$/, '') || '/'
  const gamePrefix = `${VIEW_PATHS.games}/`
  if (path.startsWith(gamePrefix)) {
    const rest = path.slice(gamePrefix.length)
    if (rest && !rest.includes('/')) {
      try {
        return { view: 'games', gameId: decodeURIComponent(rest) }
      } catch {
        return { view: 'games', gameId: null }
      }
    }
  }
  for (const [view, viewPath] of Object.entries(VIEW_PATHS) as [View, string][]) {
    if (path === viewPath) return { view, gameId: null }
  }
  return { view: 'today', gameId: null }
}

/** Ordinary left click without modifier keys: handle it in the app, not as a page load. */
export function isPlainClick(event: {
  button: number
  metaKey: boolean
  ctrlKey: boolean
  shiftKey: boolean
  altKey: boolean
}): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
}
