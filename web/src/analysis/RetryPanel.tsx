import { QUALITY_INFO } from './moveQuality.ts'
import type { RetrySpot } from './retry.ts'
import type { Retry } from './useRetry.ts'
import { useSettings } from '../settings/useSettings.ts'
import { formatSan } from '../settings/settings.ts'
import './retry.css'

const moveLabel = (spot: RetrySpot) =>
  `${Math.ceil(spot.ply / 2)}${spot.color === 'white' ? '.' : '…'}`

/** Left panel in retry mode: which mistake, feedback, hint and navigation. */
export function RetryPanel({
  retry,
  spots,
  onExit,
}: {
  retry: Retry
  spots: readonly RetrySpot[]
  onExit: () => void
}) {
  const { settings } = useSettings()
  const fmt = (san: string) => formatSan(san, settings.notation)
  const { spot, index, phase, feedback, hint } = retry
  if (!spot) return null
  const info = QUALITY_INFO[spot.quality]
  const done = phase === 'solved' || phase === 'revealed'
  const last = index === spots.length - 1
  return (
    <div className="retry">
      <p className="retry-progress">
        Fehler {index + 1} von {spots.length} · {retry.solvedPlies.size} gelöst
      </p>
      <ol className="retry-dots" aria-label="Fehlerstellen">
        {spots.map((s, i) => (
          <li key={s.ply}>
            <button
              className={`retry-dot${i === index ? ' current' : ''}${retry.solvedPlies.has(s.ply) ? ' solved' : ''}`}
              title={`Zug ${moveLabel(s)} ${fmt(s.played.san)}`}
              aria-label={`Fehler ${i + 1}: Zug ${moveLabel(s)} ${fmt(s.played.san)}`}
              onClick={() => retry.goTo(i)}
            />
          </li>
        ))}
      </ol>

      <p className="retry-task">
        In der Partie:{' '}
        <strong>
          {moveLabel(spot)} {fmt(spot.played.san)}
        </strong>{' '}
        <span className="retry-quality" style={{ color: `var(--q-${spot.quality})` }}>
          {info.symbol} {info.label}
        </span>
        <br />
        Finde einen besseren Zug für {spot.color === 'white' ? 'Weiß' : 'Schwarz'}.
      </p>

      <p className={`retry-feedback verdict-${feedback?.verdict ?? 'none'}`} role="status">
        {phase === 'checking' ? 'Stockfish prüft …' : (feedback?.text ?? 'Zieh auf dem Brett.')}
      </p>

      <div className="retry-actions">
        {!done && (
          <>
            <button onClick={retry.nextHint} disabled={hint >= 2 || phase === 'checking'}>
              💡 {hint === 0 ? 'Tipp' : 'Zug zeigen'}
            </button>
            <button onClick={retry.reveal} disabled={phase === 'checking'}>
              Lösung
            </button>
          </>
        )}
        {done && !last && (
          <button className="retry-next" onClick={() => retry.goTo(index + 1)}>
            Nächster Fehler
          </button>
        )}
        <button className="link-button" onClick={onExit}>
          {done && last ? 'Fertig' : 'Beenden'}
        </button>
      </div>
    </div>
  )
}
