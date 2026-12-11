import { useState } from 'react'
import type { PlayerProfile } from '../api/schema.gen.ts'
import type { PuzzleStart } from '../puzzles/puzzle.ts'
import {
  accuracyGrade,
  accuracySplits,
  accuracyTrend,
  extremes,
  focusList,
  motifRows,
  motifTip,
  movingAverage,
  openingRows,
  PHASE_NAMES,
  phaseRows,
  phaseTip,
  timeTroubleSummary,
  weakestPhase,
  type OpeningRow,
  type Point,
} from './insights.ts'
import './insights.css'

export interface InsightActions {
  onTrain: (start: PuzzleStart) => void
  onOpenGame: (gameId: string) => void
}

const num = (n: number, digits = 1) => n.toFixed(digits).replace('.', ',')
const dateShort = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit' })

/**
 * The player's analysis from the backend profile. `summary` = accuracy and focus
 * (start page); `full` adds phases, tactics, time trouble and openings.
 */
export function ProfileInsights({
  profile,
  mode,
  actions,
}: {
  profile: PlayerProfile
  mode: 'summary' | 'full'
  actions: InsightActions
}) {
  if (profile.gamesAnalyzed === 0)
    return (
      <p className="hint">
        Noch keine analysierte Partie. Öffne eine Partie, dann analysiert das Backend sie.
      </p>
    )
  return (
    <div className="insights">
      <AccuracyHero profile={profile} onOpenGame={actions.onOpenGame} />
      <FocusList profile={profile} onTrain={actions.onTrain} />
      {mode === 'full' && (
        <>
          <div className="insight-grid">
            <PhaseCard profile={profile} />
            <MotifCard profile={profile} onTrain={actions.onTrain} />
            <TimeCard profile={profile} />
          </div>
          <OpeningCard profile={profile} />
        </>
      )}
    </div>
  )
}

/* ---------- Accuracy: gauge + curve ---------- */

function AccuracyHero({
  profile,
  onOpenGame,
}: {
  profile: PlayerProfile
  onOpenGame: (id: string) => void
}) {
  const history = profile.accuracyHistory
  const accuracy = profile.averageAccuracy ?? 0
  const trend = accuracyTrend(history)
  const ext = extremes(history)
  const splits = accuracySplits(history)
  return (
    <article className="insight-card accuracy-hero">
      <div className="accuracy-gauge-wrap">
        <Gauge value={accuracy} />
        <p className="accuracy-grade">{accuracyGrade(accuracy)}</p>
        {trend && (
          <p className={`accuracy-trend ${trend.change >= 0 ? 'up' : 'down'}`}>
            {trend.change >= 0 ? '▲' : '▼'} {num(Math.abs(trend.change))} Punkte
            <span>
              {' '}
              – deine letzten {trend.size} Partien: Ø {Math.round(trend.recent)} %, die {trend.size}{' '}
              davor: Ø {Math.round(trend.before)} %
            </span>
          </p>
        )}
      </div>
      <div className="accuracy-main">
        <header className="accuracy-head">
          <h3>Genauigkeit pro Partie</h3>
          <span>
            {profile.gamesAnalyzed} von {profile.gamesTotal} Partien analysiert
          </span>
        </header>
        <AccuracyChart history={history.slice(-40)} onOpenGame={onOpenGame} />
        <div className="accuracy-chips">
          {splits.map((s) => (
            <span key={s.label} className="chip">
              {s.label} <strong>{Math.round(s.accuracy)} %</strong>
              <small>{s.games}</small>
            </span>
          ))}
          {ext && (
            <>
              <button className="chip chip-good" onClick={() => onOpenGame(ext.best.gameId)}>
                Beste Partie <strong>{Math.round(ext.best.accuracy)} %</strong>
                <small>{dateShort.format(new Date(ext.best.playedAt))}</small>
              </button>
              <button className="chip chip-bad" onClick={() => onOpenGame(ext.worst.gameId)}>
                Schwächste <strong>{Math.round(ext.worst.accuracy)} %</strong>
                <small>{dateShort.format(new Date(ext.worst.playedAt))}</small>
              </button>
            </>
          )}
        </div>
      </div>
    </article>
  )
}

/** Half-circle gauge from red over yellow to green, marker at `value` (0–100). */
function Gauge({ value }: { value: number }) {
  const r = 80
  const angle = Math.PI * (1 - Math.min(100, Math.max(0, value)) / 100)
  const x = 100 + r * Math.cos(angle)
  const y = 100 - r * Math.sin(angle)
  const arc = `M20,100 A${r},${r} 0 0 1 180,100`
  const length = Math.PI * r
  return (
    <svg
      className="gauge"
      viewBox="0 0 200 116"
      role="img"
      aria-label={`${Math.round(value)} % Genauigkeit`}
    >
      <defs>
        <linearGradient id="gauge-grad" x1="0" x2="1">
          <stop offset="0" stopColor="var(--q-blunder)" />
          <stop offset="0.5" stopColor="var(--q-inaccuracy)" />
          <stop offset="1" stopColor="var(--q-best)" />
        </linearGradient>
      </defs>
      <path d={arc} className="gauge-track" />
      <path
        d={arc}
        className="gauge-fill"
        strokeDasharray={`${(value / 100) * length} ${length}`}
      />
      <circle cx={x} cy={y} r="9" className="gauge-dot" />
      <text x="100" y="92" className="gauge-value">
        {Math.round(value)}
        <tspan className="gauge-unit"> %</tspan>
      </text>
    </svg>
  )
}

function AccuracyChart({
  history,
  onOpenGame,
}: {
  history: readonly Point[]
  onOpenGame: (id: string) => void
}) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 640
  const H = 190
  const pad = { l: 34, r: 10, t: 10, b: 26 }
  if (history.length < 2)
    return <p className="hint">Ab zwei analysierten Partien gibt es hier eine Kurve.</p>
  const values = history.map((p) => p.accuracy)
  const lo = Math.max(0, Math.floor((Math.min(...values) - 5) / 10) * 10)
  const hi = Math.min(100, Math.ceil((Math.max(...values) + 5) / 10) * 10)
  const x = (i: number) => pad.l + (i / (history.length - 1)) * (W - pad.l - pad.r)
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b)
  const smooth = movingAverage(values, 5)
  const line = smooth
    .map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`)
    .join(' ')
  const grid = []
  for (let g = lo; g <= hi; g += hi - lo > 40 ? 20 : 10) grid.push(g)
  // Dates under the chart: first, middle and last game.
  const ticks = [...new Set([0, Math.floor((history.length - 1) / 2), history.length - 1])]
  const shown = hover !== null ? history[hover] : null

  return (
    <div className="accuracy-plot" onMouseLeave={() => setHover(null)}>
      <svg
        className="accuracy-chart"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Genauigkeit pro Partie, älteste links, neueste rechts"
      >
        <defs>
          <linearGradient id="acc-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--accent)" stopOpacity="0.35" />
            <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {grid.map((g) => (
          <g key={g}>
            <line x1={pad.l} x2={W - pad.r} y1={y(g)} y2={y(g)} className="chart-grid" />
            <text x={pad.l - 6} y={y(g) + 4} className="chart-label">
              {g} %
            </text>
          </g>
        ))}
        {ticks.map((i) => (
          <text
            key={i}
            x={x(i)}
            y={H - 6}
            className="chart-label chart-date"
            textAnchor={i === 0 ? 'start' : i === history.length - 1 ? 'end' : 'middle'}
          >
            {dateShort.format(new Date(history[i].playedAt))}
          </text>
        ))}
        <path
          d={`${line} L${x(history.length - 1)},${H - pad.b} L${x(0)},${H - pad.b} Z`}
          fill="url(#acc-area)"
        />
        <path d={line} className="chart-avg" />
        {hover !== null && (
          <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} className="chart-guide" />
        )}
        {history.map((p, i) => (
          <circle
            key={p.gameId}
            cx={x(i)}
            cy={y(p.accuracy)}
            r={hover === i ? 7 : 4.5}
            className={`chart-dot dot-${p.color}`}
            onMouseEnter={() => setHover(i)}
            onClick={() => onOpenGame(p.gameId)}
          />
        ))}
      </svg>
      {shown && hover !== null && (
        <div
          className="chart-tip"
          style={{
            left: `${(x(hover) / W) * 100}%`,
            top: `${(y(shown.accuracy) / H) * 100}%`,
          }}
        >
          <strong>{num(shown.accuracy)} % Genauigkeit</strong>
          <span>
            {dateShort.format(new Date(shown.playedAt))} · als{' '}
            {shown.color === 'white' ? 'Weiß' : 'Schwarz'} · {TIME_CLASS[shown.timeClass]}
          </span>
          <small>Klick öffnet die Partie</small>
        </div>
      )}
      <ul className="chart-legend">
        <li>
          <span className="legend-dot dot-white" /> eine Partie als Weiß
        </li>
        <li>
          <span className="legend-dot dot-black" /> eine Partie als Schwarz
        </li>
        <li>
          <span className="legend-line" /> Schnitt der letzten 5 Partien
        </li>
        <li className="legend-hint">Je höher ein Punkt, desto genauer hast du gespielt.</li>
      </ul>
    </div>
  )
}

const TIME_CLASS = { bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapid', daily: 'Täglich' } as const

/* ---------- Focus ---------- */

function FocusList({
  profile,
  onTrain,
}: {
  profile: PlayerProfile
  onTrain: (start: PuzzleStart) => void
}) {
  const focus = focusList(profile)
  if (focus.length === 0) return null
  return (
    <section className="focus">
      <h3 className="insight-title">Darauf solltest du dich konzentrieren</h3>
      <ol className="focus-list">
        {focus.map((f, i) => (
          <li key={f.id} className={`insight-card focus-card focus-${f.id}`}>
            <span className="focus-rank">{i + 1}</span>
            <h4>{f.title}</h4>
            <p className="focus-reason">{f.reason}</p>
            <p className="focus-tip">{f.tip}</p>
            <button className="focus-go" onClick={() => onTrain(f.action.start)}>
              {f.action.label}
            </button>
          </li>
        ))}
      </ol>
    </section>
  )
}

/* ---------- Detail cards ---------- */

function PhaseCard({ profile }: { profile: PlayerProfile }) {
  const rows = phaseRows(profile)
  const weak = weakestPhase(rows)
  const max = Math.max(0.5, ...rows.map((r) => r.errors))
  return (
    <article className="insight-card">
      <h3>Partiephasen</h3>
      {weak && (
        <p className="insight-lead">
          Am teuersten ist das <strong>{PHASE_NAMES[weak.phase]}</strong>.
        </p>
      )}
      <ul className="phase-stack">
        {rows.map((r) => (
          <li key={r.phase} className={r.phase === weak?.phase ? 'is-weak' : undefined}>
            <div className="phase-stack-head">
              <span>{PHASE_NAMES[r.phase]}</span>
              <span className="phase-stack-num">
                {num(r.errors)} <small>/10 Züge</small>
              </span>
            </div>
            <span className="stack-bar" aria-hidden>
              <span className="seg-inacc" style={{ width: `${(r.inaccuracies / max) * 100}%` }} />
              <span className="seg-mistake" style={{ width: `${(r.mistakes / max) * 100}%` }} />
              <span className="seg-blunder" style={{ width: `${(r.blunders / max) * 100}%` }} />
            </span>
            <span className="phase-stack-meta">
              {r.moves} Züge
              {r.winLoss != null && ` · ${num(r.winLoss)} % Gewinnchance pro Zug verloren`}
            </span>
          </li>
        ))}
      </ul>
      <p className="stack-legend">
        <span className="seg-inacc" /> Ungenauigkeit <span className="seg-mistake" /> Fehler{' '}
        <span className="seg-blunder" /> Patzer
      </p>
      {weak && <p className="insight-tip">{phaseTip(weak.phase)}</p>}
    </article>
  )
}

function MotifCard({
  profile,
  onTrain,
}: {
  profile: PlayerProfile
  onTrain: (start: PuzzleStart) => void
}) {
  const rows = motifRows(profile, 6)
  return (
    <article className="insight-card">
      <h3>Verpasste Taktik</h3>
      {rows.length === 0 ? (
        <p className="insight-lead">Noch keine verpassten Motive erkannt.</p>
      ) : (
        <>
          <p className="insight-lead">
            Am häufigsten übersehen: <strong>{rows[0].name}</strong>.
          </p>
          <ul className="motif-bars">
            {rows.map((m) => (
              <li key={m.motif}>
                <span className="motif-bar-name">{m.name}</span>
                <span className="motif-bar" aria-hidden>
                  <span style={{ width: `${(m.missed / rows[0].missed) * 100}%` }} />
                </span>
                <span className="motif-bar-count">{m.missed}×</span>
                <button
                  className="mini-go"
                  onClick={() => onTrain({ source: 'lichess', theme: m.motif })}
                >
                  Üben
                </button>
              </li>
            ))}
          </ul>
          <p className="insight-tip">
            <strong>{rows[0].name}:</strong> {motifTip(rows[0].motif)}
          </p>
        </>
      )}
    </article>
  )
}

function TimeCard({ profile }: { profile: PlayerProfile }) {
  const t = timeTroubleSummary(profile)
  const max = Math.max(1, t.trouble, t.otherwise)
  const lead = {
    none: 'Du kommst kaum in Zeitnot – gut eingeteilt.',
    worse: 'Unter Zeitdruck wird es deutlich wackliger.',
    same: 'Zeitnot ändert an deinem Spiel wenig.',
    better: 'Unter Druck spielst du sogar sauberer.',
  }[t.verdict]
  return (
    <article className="insight-card">
      <h3>Zeitnot</h3>
      <p className="insight-lead">{lead}</p>
      <div className="time-bars">
        {[
          { label: 'in Zeitnot', value: t.trouble, bad: t.verdict === 'worse' },
          { label: 'sonst', value: t.otherwise, bad: false },
        ].map((b) => (
          <div key={b.label} className={b.bad ? 'time-col is-bad' : 'time-col'}>
            <strong>{Math.round(b.value)} %</strong>
            <span className="time-col-bar">
              <span style={{ height: `${(b.value / max) * 100}%` }} />
            </span>
            <small>Fehler {b.label}</small>
          </div>
        ))}
        <dl className="time-facts">
          <div>
            <dt>Züge in Zeitnot</dt>
            <dd>{Math.round(t.shareOfMoves)} %</dd>
          </div>
          <div>
            <dt>Auf Zeit verloren</dt>
            <dd>{t.lostOnTime}×</dd>
          </div>
        </dl>
      </div>
      <p className="insight-tip">
        {t.verdict === 'worse'
          ? 'Eröffnung zügig spielen, Bedenkzeit für die kritischen Stellungen aufheben.'
          : 'Weiter so: Zeit für die schweren Momente aufheben, einfache Züge schnell spielen.'}
      </p>
    </article>
  )
}

function OpeningCard({ profile }: { profile: PlayerProfile }) {
  const rows = openingRows(profile, 2)
  if (rows.length < 2) return null
  const count = Math.min(3, Math.floor(rows.length / 2))
  const best = rows.slice(0, count)
  const worst = rows.slice(-count).reverse()
  return (
    <article className="insight-card opening-split">
      <div>
        <h3>Eröffnungen, die laufen</h3>
        <OpeningList rows={best} />
      </div>
      <div>
        <h3>Eröffnungs-Baustellen</h3>
        <OpeningList rows={worst} />
      </div>
    </article>
  )
}

function OpeningList({ rows }: { rows: readonly OpeningRow[] }) {
  return (
    <ul className="opening-mini">
      {rows.map((o) => (
        <li key={`${o.name}-${o.color}`}>
          <span
            className={`side-badge side-${o.color}`}
            title={o.color === 'white' ? 'Weiß' : 'Schwarz'}
          />
          <span className="opening-mini-name">
            {o.name}
            <small>
              {o.games} Partien · {o.wins}S {o.draws}R {o.losses}N
              {o.accuracy != null && ` · ${Math.round(o.accuracy)} % Genauigkeit`}
            </small>
          </span>
          <span className="opening-mini-bar" aria-hidden>
            <span className="r-win" style={{ flex: o.wins }} />
            <span className="r-draw" style={{ flex: o.draws }} />
            <span className="r-loss" style={{ flex: o.losses }} />
          </span>
          <strong className="opening-mini-score">{Math.round(o.score)} %</strong>
        </li>
      ))}
    </ul>
  )
}
