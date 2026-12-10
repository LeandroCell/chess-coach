import type { AnalysisLoad } from './useAnalysis.ts'
import './analysis.css'

/** What the panel shows until the analysis is ready: progress, or why there is none. */
export function AnalysisProgress({ load }: { load: AnalysisLoad }) {
  if (load.kind === 'ready') return null
  if (load.kind === 'missing') {
    return <p className="analysis-hint">{load.reason ?? 'Keine Engine-Analyse verfügbar.'}</p>
  }
  const total = load.kind === 'running' ? load.total : null
  const done = load.kind === 'running' ? load.done : 0
  const percent = total ? Math.round((done / total) * 100) : 0
  return (
    <div className="analysis-progress" role="status">
      <div className="analysis-progress-text">
        <span className="spinner" aria-hidden />
        <span>{load.kind === 'loading' ? 'Analyse wird geladen …' : 'Stockfish analysiert …'}</span>
        {total ? (
          <span className="analysis-progress-count">
            {Math.ceil(done / 2)} / {Math.ceil(total / 2)} Züge
          </span>
        ) : null}
      </div>
      <div className="analysis-progress-bar" aria-hidden>
        <span style={{ width: `${percent}%` }} />
      </div>
    </div>
  )
}
