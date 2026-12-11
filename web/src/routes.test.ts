import { describe, expect, it } from 'vitest'
import { isPlainClick, parsePath, pathFor, VIEW_PATHS, type View } from './routes.ts'

describe('routes', () => {
  it('maps every tab to its address and back', () => {
    for (const view of Object.keys(VIEW_PATHS) as View[]) {
      expect(parsePath(pathFor({ view, gameId: null }))).toEqual({ view, gameId: null })
    }
  })

  it('opens a game in the replay by its address', () => {
    const path = pathFor({ view: 'games', gameId: 'chesscom-live-123' })
    expect(path).toBe('/partien/chesscom-live-123')
    expect(parsePath(path)).toEqual({ view: 'games', gameId: 'chesscom-live-123' })
  })

  it('keeps unusual game ids intact', () => {
    const route = { view: 'games' as const, gameId: 'a b/c' }
    expect(parsePath(pathFor(route))).toEqual(route)
  })

  it('ignores a trailing slash and sends unknown addresses to the start page', () => {
    expect(parsePath('/puzzles/')).toEqual({ view: 'puzzles', gameId: null })
    expect(parsePath('/gibt-es-nicht')).toEqual({ view: 'today', gameId: null })
    expect(parsePath('')).toEqual({ view: 'today', gameId: null })
    expect(parsePath('/partien/%E0%A4%A')).toEqual({ view: 'games', gameId: null })
  })

  it('leaves clicks with modifier keys to the browser', () => {
    const click = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false }
    expect(isPlainClick(click)).toBe(true)
    expect(isPlainClick({ ...click, ctrlKey: true })).toBe(false)
    expect(isPlainClick({ ...click, button: 1 })).toBe(false)
  })
})
