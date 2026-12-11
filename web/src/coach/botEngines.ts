import { useEffect, useState } from 'react'
import { api } from '../api/client.ts'
import type { BotEngineInfo } from '../api/schema.gen.ts'

/** What the player picks; `auto` lets the backend choose (Maia within its range). */
export type EngineChoice = 'auto' | 'stockfish' | 'maia'
export type BotEngine = BotEngineInfo['engine']

export const ENGINE_CHOICES: { id: EngineChoice; label: string; title: string }[] = [
  { id: 'auto', label: 'Automatisch', title: 'Maia, wo sie die Stärke kann, sonst Stockfish' },
  {
    id: 'maia',
    label: 'Maia',
    title: 'Menschlich: spielt Züge, die Menschen dieser Stärke spielen',
  },
  { id: 'stockfish', label: 'Stockfish', title: 'Rechenmaschine, auf die Stärke gedrosselt' },
]

export const engineName = (engine: BotEngine) => (engine === 'maia' ? 'Maia' : 'Stockfish')

/** The engine the backend will most likely use for this choice and strength. */
export function expectedEngine(
  engines: readonly BotEngineInfo[] | null,
  choice: EngineChoice,
  elo: number,
): BotEngine {
  if (choice !== 'auto') return choice
  const maia = engines?.find((e) => e.engine === 'maia')
  return maia?.available && elo >= maia.minElo && elo <= maia.maxElo ? 'maia' : 'stockfish'
}

/** A short note under the picker, or null when there is nothing to say. */
export function engineNote(
  engines: readonly BotEngineInfo[] | null,
  choice: EngineChoice,
  elo: number,
): string | null {
  const maia = engines?.find((e) => e.engine === 'maia')
  if (choice === 'maia') {
    if (maia && !maia.available)
      return `Maia ist im Backend nicht eingerichtet${maia.detail ? `: ${maia.detail}` : ''}.`
    if (maia && elo > maia.maxElo)
      return `Maia spielt höchstens etwa ${maia.maxElo} Elo, darüber wie ihr stärkstes Netz.`
    return null
  }
  if (choice === 'auto' && engines)
    return `Bei ${elo} Elo spielt ${engineName(expectedEngine(engines, choice, elo))}.`
  return null
}

let cached: Promise<BotEngineInfo[] | null> | null = null

/** `GET /api/bot/engines`, loaded once per page; null while loading or if it fails. */
export function useBotEngines(): BotEngineInfo[] | null {
  const [engines, setEngines] = useState<BotEngineInfo[] | null>(null)
  useEffect(() => {
    let live = true
    cached ??= api
      .GET('/api/bot/engines')
      .then(({ data }) => data?.engines ?? null)
      .catch(() => null)
    void cached.then((list) => {
      if (!list) cached = null // try again next time
      if (live) setEngines(list)
    })
    return () => {
      live = false
    }
  }, [])
  return engines
}
