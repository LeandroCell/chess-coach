import { api, errorMessage } from '../api/client.ts'
import type { PositionEvaluation } from '../api/schema.gen.ts'

/** Positions already evaluated in this browser tab; the backend caches as well. */
const cache = new Map<string, PositionEvaluation>()

export class EngineError extends Error {}

/** Stockfish evaluation and best move of one position via `POST /api/evaluate`. */
export async function evaluatePosition(fen: string): Promise<PositionEvaluation> {
  const cached = cache.get(fen)
  if (cached) return cached
  let result
  try {
    result = await api.POST('/api/evaluate', { body: { fen } })
  } catch {
    throw new EngineError('Backend nicht erreichbar')
  }
  const { data, error, response } = result
  if (!data) {
    throw new EngineError(
      response.status === 503
        ? 'Im Backend ist keine Engine eingerichtet (Stockfish-Pfad in backend/.env)'
        : errorMessage(error),
    )
  }
  cache.set(fen, data)
  return data
}

/** Already known evaluation, without asking the backend. */
export const cachedEvaluation = (fen: string) => cache.get(fen)
