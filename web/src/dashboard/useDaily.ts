import { useEffect, useState } from 'react'
import { api, errorMessage } from '../api/client.ts'
import type { DailyPlan } from '../api/schema.gen.ts'

export type DailyLoad =
  { kind: 'loading' } | { kind: 'ready'; plan: DailyPlan } | { kind: 'error'; message: string }

/** Today's plan from GET /api/daily, loaded each time the page opens. */
export function useDaily(): DailyLoad {
  const [load, setLoad] = useState<DailyLoad>({ kind: 'loading' })
  useEffect(() => {
    let cancelled = false
    api
      .GET('/api/daily')
      .then(({ data, error }) => {
        if (cancelled) return
        setLoad(
          data ? { kind: 'ready', plan: data } : { kind: 'error', message: errorMessage(error) },
        )
      })
      .catch(() => !cancelled && setLoad({ kind: 'error', message: 'Backend nicht erreichbar.' }))
    return () => {
      cancelled = true
    }
  }, [])
  return load
}
