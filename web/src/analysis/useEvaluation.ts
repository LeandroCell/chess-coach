import { useEffect, useState } from 'react'
import { cachedEvaluation, evaluatePosition } from './evaluate.ts'
import type { EvalPoint } from './evalBar.ts'

/** Wait this long after the last change before asking the engine (stepping through moves). */
const DEBOUNCE_MS = 250

export interface LiveEval {
  /** Latest evaluation; while a new one loads, the previous one stays so the bar glides. */
  point: EvalPoint | null
  pending: boolean
  /** Why there is no evaluation (no engine, backend down …). */
  error?: string
}

type Result = { fen: string; point: EvalPoint | null; error?: string }

const toPoint = (e: { eval: EvalPoint['eval']; winPercent: number }): EvalPoint => ({
  eval: e.eval,
  winPercent: e.winPercent,
})

/** Quick Stockfish evaluation of one position via `POST /api/evaluate`. `null` = do not ask. */
export function useEvaluation(fen: string | null): LiveEval {
  const [result, setResult] = useState<Result | null>(null)

  useEffect(() => {
    if (!fen || cachedEvaluation(fen)) return
    let cancelled = false
    const timer = setTimeout(async () => {
      try {
        const data = await evaluatePosition(fen)
        if (!cancelled) setResult({ fen, point: toPoint(data) })
      } catch (e) {
        if (!cancelled) setResult({ fen, point: null, error: (e as Error).message })
      }
    }, DEBOUNCE_MS)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [fen])

  if (!fen) return { point: null, pending: false }
  const cached = cachedEvaluation(fen)
  if (cached) return { point: toPoint(cached), pending: false }
  if (result?.fen === fen) return { point: result.point, pending: false, error: result.error }
  return { point: result?.point ?? null, pending: true }
}
