import { useMemo, useState } from 'react'
import type { MyGame } from './achievements.ts'
import {
  MODES,
  PERIODS,
  periodStats,
  latestMode,
  playedModes,
  ratingSeries,
  type Mode,
  type RatingPoint,
} from './ratings.ts'

const day = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit' })
const signed = (n: number) => (n > 0 ? `+${n}` : String(n))
const tone = (n: number | null) => (n === null || n === 0 ? undefined : n > 0 ? 'good' : 'bad')

/** Chess.com rating per mode: current value, history and change over a chosen period. */
export function RatingSection({ games }: { games: readonly MyGame[] }) {
  const modes = useMemo(() => playedModes(games), [games])
  const [mode, setMode] = useState<Mode | null>(null)
  const [period, setPeriod] = useState('7d')
  const active = mode ?? latestMode(modes)
  const series = useMemo(() => (active ? ratingSeries(games, active) : []), [games, active])
  const days = PERIODS.find((p) => p.id === period)?.days ?? null
  const stats = useMemo(() => periodStats(series, days, new Date()), [series, days])

  if (!active) return null
  const label = (m: Mode) => MODES.find((x) => x.id === m)!
  const peak = Math.max(...series.map((p) => p.rating))

  return (
    <section>
      <header className="stats-heading">
        <h2>Rating</h2>
        <span className="stats-count">Chess.com-Wertung, Stand deiner letzten Partie je Modus</span>
      </header>

      <div className="mode-tabs" role="tablist" aria-label="Spielmodus">
        {modes.map((m) => (
          <button
            key={m.mode}
            role="tab"
            aria-selected={m.mode === active}
            className={`mode-tab${m.mode === active ? ' active' : ''}`}
            onClick={() => setMode(m.mode)}
          >
            <span className="mode-icon" aria-hidden>
              {label(m.mode).icon}
            </span>
            <span className="mode-name">{label(m.mode).label}</span>
            <strong className="mode-rating">{m.rating}</strong>
            <span className="mode-games">{m.games} Partien</span>
          </button>
        ))}
      </div>

      <div className="rating-panel">
        <div className="rating-toolbar">
          <div className="segmented" role="group" aria-label="Zeitraum">
            {PERIODS.map((p) => (
              <button
                key={p.id}
                className={p.id === period ? 'active' : undefined}
                aria-pressed={p.id === period}
                onClick={() => setPeriod(p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>
          <span className="rating-peak-all">
            Bestwert {label(active).label}: {peak}
          </span>
        </div>

        <dl className="rating-figures">
          <div>
            <dt>Veränderung</dt>
            <dd className={tone(stats.change)}>
              {stats.change === null ? '–' : signed(stats.change)}
            </dd>
          </div>
          <div>
            <dt>Ø pro Partie</dt>
            <dd className={tone(stats.perGame)}>
              {stats.perGame === null ? '–' : signed(stats.perGame)}
            </dd>
          </div>
          <div>
            <dt>Partien</dt>
            <dd>
              {stats.games}
              {stats.games > 0 && (
                <span className="rating-record">
                  {' '}
                  <span className="good">{stats.wins}S</span> · {stats.draws}R ·{' '}
                  <span className="bad">{stats.losses}N</span>
                </span>
              )}
            </dd>
          </div>
          <div>
            <dt>Hoch / Tief</dt>
            <dd>{stats.high === null ? '–' : `${stats.high} / ${stats.low}`}</dd>
          </div>
        </dl>

        {stats.games === 0 ? (
          <p className="hint rating-empty">
            In diesem Zeitraum keine {label(active).label}-Partie. Wähle einen längeren Zeitraum.
          </p>
        ) : (
          <RatingChart points={stats.points} />
        )}
      </div>
    </section>
  )
}

/** Rating line with a dot per game (green win, red loss, grey draw). */
function RatingChart({ points }: { points: readonly RatingPoint[] }) {
  const W = 1000
  const H = 220
  const PAD = { top: 14, right: 12, bottom: 24, left: 44 }
  const ratings = points.map((p) => p.rating)
  const min = Math.min(...ratings)
  const max = Math.max(...ratings)
  const span = Math.max(20, max - min)
  const lo = Math.floor((min - span * 0.1) / 10) * 10
  const hi = Math.ceil((max + span * 0.1) / 10) * 10
  const x = (i: number) =>
    PAD.left + (points.length === 1 ? 0.5 : i / (points.length - 1)) * (W - PAD.left - PAD.right)
  const y = (r: number) => PAD.top + (1 - (r - lo) / (hi - lo)) * (H - PAD.top - PAD.bottom)
  const line = points
    .map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.rating).toFixed(1)}`)
    .join(' ')
  const ticks = [lo, Math.round((lo + hi) / 2), hi]

  return (
    <svg className="rating-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Rating-Verlauf">
      {ticks.map((t) => (
        <g key={t}>
          <line className="chart-grid" x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} />
          <text className="chart-tick" x={PAD.left - 8} y={y(t) + 4} textAnchor="end">
            {t}
          </text>
        </g>
      ))}
      <path
        className="chart-area"
        d={`${line} L${x(points.length - 1)},${H - PAD.bottom} L${x(0)},${H - PAD.bottom} Z`}
      />
      <path className="chart-line" d={line} />
      {points.map((p, i) => (
        <circle key={i} className={`chart-dot dot-${p.outcome}`} cx={x(i)} cy={y(p.rating)} r="4.5">
          <title>{`${day.format(new Date(p.at))}: ${p.rating} gegen ${p.opponent}`}</title>
        </circle>
      ))}
      <text className="chart-tick" x={PAD.left} y={H - 6}>
        {day.format(new Date(points[0].at))}
      </text>
      <text className="chart-tick" x={W - PAD.right} y={H - 6} textAnchor="end">
        {day.format(new Date(points.at(-1)!.at))}
      </text>
    </svg>
  )
}
