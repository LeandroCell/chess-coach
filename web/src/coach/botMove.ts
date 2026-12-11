import { api, errorMessage } from '../api/client.ts'
import type { BotMove, BotMoveRequest } from '../api/schema.gen.ts'
import { EngineError } from '../analysis/evaluate.ts'

/** The coach's move at the given strength, chosen by the backend (`POST /api/bot/move`). */
export async function fetchBotMove(
  fen: string,
  elo: number,
  engine: NonNullable<BotMoveRequest['engine']> = 'auto',
): Promise<BotMove> {
  let result
  try {
    result = await api.POST('/api/bot/move', { body: { fen, elo, engine } })
  } catch {
    throw new EngineError('Backend nicht erreichbar')
  }
  const { data, error, response } = result
  if (!data) {
    throw new EngineError(
      response.status === 503
        ? engine === 'maia'
          ? 'Maia ist im Backend nicht eingerichtet (LC0_PATH in backend/.env)'
          : 'Im Backend ist keine Engine eingerichtet (Stockfish-Pfad in backend/.env)'
        : errorMessage(error),
    )
  }
  return data
}
