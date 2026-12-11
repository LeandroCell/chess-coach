import { api, errorMessage } from '../api/client.ts'
import type { BotMove } from '../api/schema.gen.ts'
import { EngineError } from '../analysis/evaluate.ts'

/** The coach's move at the given strength, chosen by the backend (`POST /api/bot/move`). */
export async function fetchBotMove(fen: string, elo: number): Promise<BotMove> {
  let result
  try {
    result = await api.POST('/api/bot/move', { body: { fen, elo } })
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
  return data
}
