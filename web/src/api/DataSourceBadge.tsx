import { useEffect, useState } from 'react'
import { api, apiMode, errorMessage } from './client.ts'

type State =
  { kind: 'loading' } | { kind: 'ok'; total: number } | { kind: 'error'; message: string }

const MODE_LABEL = { fixtures: 'Beispieldaten', api: 'Backend' } as const

/**
 * Shows where data comes from and whether it is reachable.
 * Not shown in the main UI on purpose: meant for the future settings page.
 */
export function DataSourceBadge() {
  const [state, setState] = useState<State>({ kind: 'loading' })

  useEffect(() => {
    let cancelled = false
    api
      .GET('/api/games', { params: { query: { limit: 1 } } })
      .then(({ data, error }) => {
        if (cancelled) return
        setState(
          data
            ? { kind: 'ok', total: data.total }
            : { kind: 'error', message: errorMessage(error) },
        )
      })
      .catch(() => !cancelled && setState({ kind: 'error', message: 'nicht erreichbar' }))
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <p className={`data-source data-source-${state.kind}`}>
      <span className="data-source-dot" />
      Datenquelle: <strong>{MODE_LABEL[apiMode]}</strong>
      {state.kind === 'loading' && ' Â· lÃ¤dt â€¦'}
      {state.kind === 'ok' && ` Â· ${state.total} ${state.total === 1 ? 'Partie' : 'Partien'}`}
      {state.kind === 'error' && ` Â· Fehler: ${state.message}`}
    </p>
  )
}
