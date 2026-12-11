/**
 * Move explanations by a language model (Claude or local Ollama), from the
 * backend: `POST /api/games/{gameId}/moves/{ply}/explanation`. The backend
 * gives the model only Stockfish facts and checks every move it names; we
 * only show the text. Without a model (503) the own text blocks stay.
 */
import { useEffect, useState } from 'react'
import { api, errorMessage } from '../api/client.ts'
import type { MoveExplanation } from '../api/schema.gen.ts'

export type LlmResult =
  | { kind: 'ok'; text: string; model: string; provider: MoveExplanation['provider'] }
  | { kind: 'unavailable'; reason: string }

export type LlmState = { kind: 'idle' } | { kind: 'loading' } | LlmResult

/** Results per `gameId:ply`; the backend stores explanations as well. */
const results = new Map<string, Promise<LlmResult>>()

/** Wait this long on a move before asking, so skipping through a game asks nothing. */
export const ASK_DELAY_MS = 350

export function toResult(
  data: MoveExplanation | undefined,
  status: number,
  error: Parameters<typeof errorMessage>[0],
): LlmResult {
  if (data?.text.trim()) {
    return { kind: 'ok', text: data.text.trim(), model: data.model, provider: data.provider }
  }
  if (status === 503) return { kind: 'unavailable', reason: 'Kein Sprachmodell im Backend' }
  return { kind: 'unavailable', reason: data ? 'Leere Antwort' : errorMessage(error) }
}

export function fetchExplanation(gameId: string, ply: number): Promise<LlmResult> {
  const key = `${gameId}:${ply}`
  let result = results.get(key)
  if (!result) {
    result = api
      .POST('/api/games/{gameId}/moves/{ply}/explanation', { params: { path: { gameId, ply } } })
      .then(({ data, error, response }) => toResult(data, response.status, error))
      .catch(() => ({ kind: 'unavailable', reason: 'Backend nicht erreichbar' }) as const)
    // Failures are not kept: the model may be up the next time.
    void result.then((r) => r.kind === 'unavailable' && results.delete(key))
    results.set(key, result)
  }
  return result
}

/** The model's explanation of the move that led to `ply`, or idle when `enabled` is false. */
export function useLlmExplanation(gameId: string, ply: number, enabled: boolean): LlmState {
  const [state, setState] = useState<{ key: string; value: LlmState } | null>(null)
  const key = `${gameId}:${ply}`
  useEffect(() => {
    if (!enabled || ply < 1) return
    let live = true
    const timer = setTimeout(() => {
      setState({ key, value: { kind: 'loading' } })
      void fetchExplanation(gameId, ply).then((value) => live && setState({ key, value }))
    }, ASK_DELAY_MS)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [enabled, gameId, ply, key])
  if (!enabled || ply < 1) return { kind: 'idle' }
  // Until the delay has passed, a new move counts as loading (not as the old answer).
  return state?.key === key ? state.value : { kind: 'loading' }
}

/** Short source line under an explanation, e.g. "KI (Ollama · gemma3:4b)". */
export const modelLabel = (r: Extract<LlmResult, { kind: 'ok' }>) =>
  `KI (${r.provider === 'claude' ? 'Claude' : 'Ollama'} · ${r.model})`
