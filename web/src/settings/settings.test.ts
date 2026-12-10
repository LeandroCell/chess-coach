import { describe, expect, it } from 'vitest'
import { BOARD_THEMES, DEFAULT_SETTINGS, formatSan, parseSettings } from './settings.ts'

describe('parseSettings', () => {
  it('falls back to the defaults for missing or broken data', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS)
    expect(parseSettings('not json')).toEqual(DEFAULT_SETTINGS)
    expect(parseSettings('42')).toEqual(DEFAULT_SETTINGS)
  })

  it('keeps valid fields and drops invalid or unknown ones', () => {
    const stored = JSON.stringify({
      boardTheme: 'ocean',
      pieceSet: 'nope',
      coordScale: 1.2,
      animationMs: 9999,
      autoImportMinutes: 5,
      chesscomUsername: 'JstnChessIl',
      somethingOld: true,
    })
    expect(parseSettings(stored)).toEqual({
      ...DEFAULT_SETTINGS,
      boardTheme: 'ocean',
      coordScale: 1.2,
      autoImportMinutes: 5,
      chesscomUsername: 'JstnChessIl',
    })
  })
})

describe('board themes', () => {
  it('has 15 themes with unique ids and real colors', () => {
    expect(BOARD_THEMES).toHaveLength(15)
    expect(new Set(BOARD_THEMES.map((t) => t.id)).size).toBe(15)
    for (const theme of BOARD_THEMES) {
      expect(theme.light).toMatch(/^#[0-9a-f]{6}$/)
      expect(theme.dark).toMatch(/^#[0-9a-f]{6}$/)
    }
  })
})

describe('formatSan', () => {
  it.each([
    ['Nxf3+', 'en', 'Nxf3+'],
    ['Nxf3+', 'de', 'Sxf3+'],
    ['Qd8#', 'de', 'Dd8#'],
    ['Rxb1', 'de', 'Txb1'],
    ['Bb4#', 'de', 'Lb4#'],
    ['exd8=Q', 'de', 'exd8=D'],
    ['O-O-O', 'de', 'O-O-O'],
    ['Nf3', 'figurine', '♘f3'],
    ['bxc8=N', 'figurine', 'bxc8=♘'],
    ['e4', 'figurine', 'e4'],
  ] as const)('%s (%s) -> %s', (san, notation, expected) => {
    expect(formatSan(san, notation)).toBe(expected)
  })
})
