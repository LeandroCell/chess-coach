import { describe, expect, it } from 'vitest'
import type { BotEngineInfo } from '../api/schema.gen.ts'
import { engineNote, expectedEngine } from './botEngines.ts'

const stockfish: BotEngineInfo = {
  engine: 'stockfish',
  available: true,
  minElo: 100,
  maxElo: 3000,
  detail: null,
}
const maia: BotEngineInfo = {
  engine: 'maia',
  available: true,
  minElo: 100,
  maxElo: 1725,
  detail: null,
}
const noMaia: BotEngineInfo = { ...maia, available: false, detail: 'LC0_PATH fehlt' }
const own: BotEngineInfo = { ...stockfish, engine: 'own', maxElo: 1770 }
const noOwn: BotEngineInfo = { ...own, available: false, detail: 'OWN_ENGINE_PATH fehlt' }

describe('expectedEngine', () => {
  it('auto uses Maia inside its range', () => {
    expect(expectedEngine([stockfish, maia], 'auto', 800)).toBe('maia')
    expect(expectedEngine([stockfish, maia], 'auto', 1725)).toBe('maia')
  })
  it('auto falls back to Stockfish above the range or without Maia', () => {
    expect(expectedEngine([stockfish, maia], 'auto', 2000)).toBe('stockfish')
    expect(expectedEngine([stockfish, noMaia], 'auto', 800)).toBe('stockfish')
    expect(expectedEngine(null, 'auto', 800)).toBe('stockfish')
  })
  it('a fixed choice stays', () => {
    expect(expectedEngine([stockfish, maia], 'stockfish', 800)).toBe('stockfish')
    expect(expectedEngine([stockfish, maia], 'maia', 2400)).toBe('maia')
    expect(expectedEngine([stockfish, maia, own], 'own', 800)).toBe('own')
  })
  it('auto never picks our own engine', () => {
    expect(expectedEngine([stockfish, noMaia, own], 'auto', 800)).toBe('stockfish')
  })
})

describe('engineNote', () => {
  it('says why Maia cannot play', () => {
    expect(engineNote([stockfish, noMaia], 'maia', 800)).toBe(
      'Maia ist im Backend nicht eingerichtet: LC0_PATH fehlt.',
    )
  })
  it('warns above Maia’s strongest net', () => {
    expect(engineNote([stockfish, maia], 'maia', 2000)).toContain('höchstens etwa 1725 Elo')
    expect(engineNote([stockfish, maia], 'maia', 1200)).toBeNull()
  })
  it('names the engine for auto', () => {
    expect(engineNote([stockfish, maia], 'auto', 2000)).toBe('Bei 2000 Elo spielt Stockfish.')
    expect(engineNote(null, 'auto', 2000)).toBeNull()
    expect(engineNote([stockfish, maia], 'stockfish', 800)).toBeNull()
  })
  it('explains our own engine', () => {
    expect(engineNote([stockfish, maia, noOwn], 'own', 800)).toBe(
      'Die eigene Engine ist im Backend nicht eingerichtet: OWN_ENGINE_PATH fehlt.',
    )
    expect(engineNote([stockfish, maia, own], 'own', 2400)).toContain('höchstens etwa 1770 Elo')
    expect(engineNote([stockfish, maia, own], 'own', 1500)).toBeNull()
  })
})
