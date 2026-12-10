import { useEffect, useState } from 'react'
import { api, errorMessage } from '../api/client.ts'
import type { EvalPoint } from './evalBar.ts'

/** Wait this long after the last change before asking the engine (stepping through moves). */
const DEBOUNCE_MS = 250

/** Positions already evaluated in this browser tab; the backend caches as well. */
const cache = new Map<string, EvalPoint>()

export interface LiveEval {
  /** Latest evaluation; while a new one loads, the previous one stays so the bar glides. */
  point: EvalPoint | null
  pending: boolean
  /** Why there is no evaluation (no engine, backend down …). */
  error?: string
}

type Result = { fen: string; point: EvalPoint | null; error?: string }

/** Quick Stockfish evaluation of one position via `POST /api/evaluate`. `null` = do not ask. */
export function useEvaluation(fen: string | null): LiveEval {
  const [result, setResult] = useState<Result | null>(null)

  useEffect(() => {
    if (!fen || cache.has(fen)) return
    let cancelled = false
    const timer = setTimeout(async () => {
      try {
        const { data, error, response } = await api.POST('/api/evaluate', { body: { fen } })
        if (cancelled) return
        if (data) {
          const point = { eval: data.eval, winPercent: data.winPercent }
          cache.set(fen, point)
          setResult({ fen, point })
        } else {
          setResult({
            fen,
            point: null,
            error:
              response.status === 503
                ? 'Im Backend ist keine Engine eingerichtet (Stockfish-Pfad in backend/.env)'
                : errorMessage(error),
          })
        }
      } catch {
        if (!cancelled) setResult({ fen, point: null, error: 'Backend nicht erreichbar' })
      }
    }, DEBOUNCE_MS)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [fen])

  if (!fen) return { point: null, pending: false }
  const cached = cache.get(fen)
  if (cached) return { point: cached, pending: false }
  if (result?.fen === fen) return { point: result.point, pending: false, error: result.error }
  return { point: result?.point ?? null, pending: true }
}
