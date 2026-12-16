import { useMemo, useState } from 'react'
import { accuracyBand, linearTrend } from '../profile/insights.ts'
import { chesscomEstimate, type PuzzleStart } from './puzzle.ts'
import type { PuzzleRecord } from './puzzleLog.ts'
import { difficultyRows, puzzleOverview, ratingSeries, themeRows } from './puzzleStats.ts'
import './puzzleStats.css'

// Puzzle statistics for the achievements tab. Every rating is shown on the
// Chess.com scale (chesscomEstimate), never as the raw Lichess number.

const num = (n: number, digits = 0) =>
  n.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits })
const dateShort = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit' })
const cc = (lichess: number) => chesscomEstimate(lichess)

function duration(seconds: number): string {
  if (seconds < 60) return `${Math.round(seconds)} s`
  return `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')} min`
}

export function PuzzleStats({
  log,
  onTrain,
}: {
  log: readonly PuzzleRecord[]
  onTrain: (start: PuzzleStart) => void
}) {
  const o = useMemo(() => puzzleOverview(log), [log])
  const series = useMemo(() => ratingSeries(log), [log])
  const themes = useMemo(() => themeRows(log), [log])
  const current = series.at(-1)?.rating ?? null
  const bands = useMemo(() => difficultyRows(log, current), [log, current])

  if (log.length === 0)
    return (
      <div className="insight-card puzzle-empty">
        <p>
          Hier landen ab jetzt alle Puzzles, die du löst: wie viele, wie sauber, welche Motive dir
          liegen und wie dein Puzzle-Rating steigt.
        </p>
        <button className="focus-go" onClick={() => onTrain({ source: 'lichess' })}>
          Erstes Puzzle lösen
        </button>
      </div>
    )

  const first = series[0]?.rating ?? null
  const tiles = [
    {
      label: 'Puzzle-Rating',
      value: current === null ? '–' : `ca. ${cc(current)}`,
      detail:
        current !== null && first !== null
          ? `${cc(current) >= cc(first) ? '▲' : '▼'} ${Math.abs(cc(current) - cc(first))} seit Start (Chess.com-Skala)`
          : 'Chess.com-Skala',
    },
    { label: 'Gelöst', value: num(o.solved), detail: `von ${num(o.attempted)} versucht` },
    {
      label: 'Ohne Hilfe',
      value: `${num(o.cleanRate)} %`,
      detail: `${num(o.clean)} beim ersten Versuch, ohne Hinweis`,
    },
    {
      label: 'Beste Serie',
      value: num(o.bestStreak),
      detail: `gerade ${num(o.currentStreak)} in Folge`,
    },
    {
      label: 'Ø Schwierigkeit',
      value: o.avgDifficulty === null ? '–' : `ca. ${o.avgDifficulty}`,
      detail: o.avgSeconds === null ? '' : `Ø ${duration(o.avgSeconds)} pro Puzzle`,
    },
    {
      label: 'Heute',
      value: num(o.today),
      detail: `an ${num(o.activeDays)} ${o.activeDays === 1 ? 'Tag' : 'Tagen'} trainiert`,
    },
  ]

  return (
    <div className="insights">
      <ul className="puzzle-tiles">
        {tiles.map((t) => (
          <li key={t.label} className="insight-card">
            <span className="tile-label">{t.label}</span>
            <strong className="tile-value">{t.value}</strong>
            <span className="tile-detail">{t.detail}</span>
          </li>
        ))}
      </ul>

      <div className="insight-card">
        <h3>Deine letzten Puzzles</h3>
        <PuzzleChart log={log} />
      </div>

      <div className="insight-grid puzzle-grid">
        <div className="insight-card">
          <h3>Motive</h3>
          {themes.length === 0 ? (
            <p className="hint">Ab drei Puzzles pro Motiv steht hier, was dir liegt.</p>
          ) : (
            <>
              <p className="insight-lead">
                Anteil ohne Hilfe gelöst. Ganz oben liegt dir am meisten,{' '}
                <strong>unten lohnt sich Üben</strong>.
              </p>
              <ul className="motif-bars rate-bars">
                {themes.slice(0, 10).map((t) => (
                  <li key={t.theme}>
                    <span className="motif-bar-name" title={t.name}>
                      {t.name}
                    </span>
                    <span className="motif-bar">
                      <span
                        className={`rate-fill band-${accuracyBand(t.rate)}`}
                        style={{ width: `${Math.max(3, t.rate)}%` }}
                      />
                    </span>
                    <span className="motif-bar-count">
                      {num(t.rate)} %<small> · {t.attempts}</small>
                    </span>
                    <button
                      className="mini-go"
                      onClick={() => onTrain({ source: 'lichess', theme: t.theme })}
                    >
                      Üben
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        <div className="insight-card">
          <h3>Nach Schwierigkeit</h3>
          {bands.length === 0 ? (
            <p className="hint">Sobald das Backend dir ein Rating gibt, siehst du hier mehr.</p>
          ) : (
            <>
              <p className="insight-lead">
                Puzzles im Vergleich zu deinem jetzigen Rating – und wie oft du sie ohne Hilfe
                schaffst.
              </p>
              <ul className="motif-bars rate-bars diff-bars">
                {bands.map((b) => (
                  <li key={b.label}>
                    <span className="motif-bar-name">{b.label}</span>
                    <span className="motif-bar">
                      <span
                        className={`rate-fill band-${accuracyBand(b.rate)}`}
                        style={{ width: `${Math.max(3, b.rate)}%` }}
                      />
                    </span>
                    <span className="motif-bar-count">
                      {num(b.rate)} %<small> · {b.attempts}</small>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

const RESULT = {
  clean: 'ohne Hilfe gelöst',
  helped: 'mit Hilfe gelöst',
  failed: 'nicht gelöst',
} as const
const result = (r: PuzzleRecord) => (r.clean ? 'clean' : r.solved ? 'helped' : 'failed')

/**
 * The last puzzles as bars (height = difficulty, colour = result) with the own
 * rating as a line and its regression line as the trend.
 */
function PuzzleChart({ log }: { log: readonly PuzzleRecord[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const shown = log.slice(-60)
  // Wider than the accuracy chart: this one spans the whole section.
  const W = 1000
  const H = 230
  const pad = { l: 40, r: 90, t: 12, b: 24 }
  const diffs = shown.map((r) => cc(r.rating))
  // Own rating after each shown puzzle; carried forward where none was sent.
  const ratings: (number | null)[] = []
  let last: number | null = null
  for (const r of shown) {
    if (r.ratingAfter !== null) last = cc(r.ratingAfter)
    ratings.push(last)
  }
  const known = ratings.filter((v): v is number => v !== null)
  const all = [...diffs, ...known]
  const lo = Math.max(0, Math.floor((Math.min(...all) - 60) / 100) * 100)
  const hi = Math.ceil((Math.max(...all) + 60) / 100) * 100
  const slot = (W - pad.l - pad.r) / shown.length
  const barW = Math.max(3, Math.min(18, slot * 0.62))
  const cx = (i: number) => pad.l + slot * (i + 0.5)
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b)
  const step = hi - lo > 600 ? 200 : 100
  const grid: number[] = []
  for (let g = lo; g <= hi; g += step) grid.push(g)
  const line = ratings
    .map((v, i) => (v === null ? null : `${cx(i).toFixed(1)},${y(v).toFixed(1)}`))
    .filter(Boolean)
    .map((pt, i) => `${i ? 'L' : 'M'}${pt}`)
    .join(' ')
  const firstKnown = ratings.findIndex((v) => v !== null)
  const trend = known.length >= 3 ? linearTrend(known) : null
  const trendEnd = trend ? trend.intercept + trend.slope * (known.length - 1) : 0
  const ticks = [...new Set([0, Math.floor((shown.length - 1) / 2), shown.length - 1])]
  const tip = hover !== null ? shown[hover] : null

  return (
    <div className="accuracy-plot" onMouseLeave={() => setHover(null)}>
      <svg
        className="accuracy-chart"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Letzte Puzzles als Balken nach Schwierigkeit, mit deinem Rating als Linie"
      >
        {grid.map((g) => (
          <g key={g}>
            <line x1={pad.l} x2={W - pad.r} y1={y(g)} y2={y(g)} className="chart-grid" />
            <text x={pad.l - 6} y={y(g) + 4} className="chart-label">
              {g}
            </text>
          </g>
        ))}
        {ticks.map((i) => (
          <text
            key={i}
            x={cx(i)}
            y={H - 6}
            className="chart-label chart-date"
            textAnchor={i === 0 ? 'start' : i === shown.length - 1 ? 'end' : 'middle'}
          >
            {dateShort.format(new Date(shown[i].at))}
          </text>
        ))}
        {shown.map((r, i) => (
          <rect
            key={`${r.id}-${i}`}
            x={cx(i) - barW / 2}
            width={barW}
            y={y(diffs[i])}
            height={y(lo) - y(diffs[i])}
            rx={Math.min(4, barW / 2)}
            className={`acc-bar puzzle-${result(r)}${
              hover === null ? '' : hover === i ? ' is-hover' : ' is-dim'
            }`}
            onMouseEnter={() => setHover(i)}
          />
        ))}
        {line && <path d={line} className="puzzle-rating-line" />}
        {trend && firstKnown >= 0 && (
          <>
            <line
              x1={cx(firstKnown)}
              x2={cx(shown.length - 1)}
              y1={y(trend.intercept)}
              y2={y(trendEnd)}
              className="chart-trend"
            />
            <text x={W - pad.r + 6} y={y(trendEnd) + 4} className="chart-tag tag-trend">
              Trend {trend.slope >= 0 ? '▲' : '▼'}
            </text>
          </>
        )}
        {known.length > 0 && (
          <text x={W - pad.r + 6} y={y(known.at(-1)!) - 10} className="chart-tag tag-rating">
            Du: {known.at(-1)}
          </text>
        )}
      </svg>
      {tip && hover !== null && (
        <div
          className="chart-tip"
          style={{ left: `${(cx(hover) / W) * 100}%`, top: `${(y(diffs[hover]) / H) * 100}%` }}
        >
          <strong>Schwierigkeit ca. {diffs[hover]}</strong>
          <span>
            {dateShort.format(new Date(tip.at))} · {RESULT[result(tip)]}
            {tip.misses > 0 ? ` · ${tip.misses}× daneben` : ''}
            {tip.hints > 0 ? ` · ${tip.hints} Hinweis${tip.hints > 1 ? 'e' : ''}` : ''}
          </span>
          {tip.seconds !== null && <small>{duration(tip.seconds)}</small>}
        </div>
      )}
      <div className="chart-explain">
        <p>
          <strong>Jeder Balken ist ein Puzzle</strong> – je höher, desto schwerer (Chess.com-Skala):{' '}
          <span className="key band-good">grün ohne Hilfe gelöst</span>,{' '}
          <span className="key band-ok">gelb mit Hinweis oder Fehlversuch</span>,{' '}
          <span className="key band-weak">rot nicht gelöst</span>.
        </p>
        {known.length > 0 && (
          <p>
            <span className="legend-rating" /> <strong>Dein Puzzle-Rating</strong>
            {trend && (
              <>
                {' '}
                · <span className="legend-trend" /> <strong>Trend</strong>:{' '}
                {Math.abs(trend.slope * 10) < 2
                  ? 'ungefähr gleichbleibend.'
                  : `${trend.slope > 0 ? 'steigt' : 'fällt'} – etwa ${num(Math.abs(trend.slope * 10))} Punkte pro 10 Puzzles.`}
              </>
            )}
          </p>
        )}
      </div>
    </div>
  )
}
