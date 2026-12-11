import { Fragment, useMemo, useState } from 'react'
import type { Color, GameSummary, PlayerProfile } from '../api/schema.gen.ts'
import { homePlayer } from '../games/gameList.ts'
import { myUsername } from '../settings/settings.ts'
import { useSettings } from '../settings/useSettings.ts'
import {
  achievements,
  almostThere,
  LEVEL_NAMES,
  myGames,
  rankFor,
  type Achievement,
  type Category,
  type MyGame,
} from './achievements.ts'
import { openingStats, winRate, type Record3 } from './openingStats.ts'
import { motifName, overview, records, type Overview } from './records.ts'
import { useAllGames } from './useAllGames.ts'
import { useProfile } from './useProfile.ts'
import { OpeningPlayer } from './OpeningPlayer.tsx'
import { theoryFor } from './openingTheory.ts'
import { RatingSection } from './RatingSection.tsx'
import { MODES, playedModes, ratingSeries } from './ratings.ts'
import './stats.css'

const CATEGORIES: Category[] = ['Siege', 'Ausdauer', 'Stil', 'Präzision', 'Geheim']

const COLOR_FILTERS: { id: Color | 'all'; label: string }[] = [
  { id: 'all', label: 'Alle' },
  { id: 'white', label: 'Mit Weiß' },
  { id: 'black', label: 'Mit Schwarz' },
]

type Show = 'all' | 'unlocked' | 'open'
const SHOW_FILTERS: { id: Show; label: string }[] = [
  { id: 'all', label: 'Alle' },
  { id: 'unlocked', label: 'Freigeschaltet' },
  { id: 'open', label: 'Offen' },
]

const dateFormat = new Intl.DateTimeFormat('de-DE', {
  day: '2-digit',
  month: '2-digit',
  year: '2-digit',
})

/** Trophy room: rank and rating, records, achievements, weak spots and openings. */
export function AchievementsPage() {
  const load = useAllGames()
  const { settings } = useSettings()
  const me =
    load.kind === 'ready' ? homePlayer(load.games, myUsername(settings) ?? undefined) : null
  const profile = useProfile(me)

  if (load.kind === 'loading') return <p className="hint">Partien werden geladen …</p>
  if (load.kind === 'error') return <p className="stats-error">{load.message}</p>
  if (!me) {
    return (
      <p className="hint">
        Trag in den Einstellungen deinen Chess.com-Namen ein, dann zählen die Partien für dich.
      </p>
    )
  }
  return <Stats games={load.games} me={me} profile={profile} />
}

function Stats({
  games,
  me,
  profile,
}: {
  games: readonly GameSummary[]
  me: string
  profile: PlayerProfile | null
}) {
  const mine = useMemo(() => myGames(games, me), [games, me])
  const list = useMemo(() => achievements({ games: mine, profile }), [mine, profile])
  const stats = useMemo(() => overview(mine), [mine])
  const bests = useMemo(() => records(mine, profile), [mine, profile])
  const points = list.reduce((sum, a) => sum + a.points, 0)
  const near = almostThere(list)

  return (
    <div className="stats">
      <PlayerCard name={me} stats={stats} points={points} games={mine} />

      <RatingSection games={mine} />

      {near.length > 0 && (
        <section>
          <header className="stats-heading">
            <h2>Fast geschafft</h2>
          </header>
          <ul className="near-grid">
            {near.map((a) => (
              <li key={a.id} className={`near level-${a.level}`}>
                <Ring progress={a.progress}>
                  <span aria-hidden>{a.icon}</span>
                </Ring>
                <div>
                  <strong>{a.title}</strong>
                  <p>{a.goal}</p>
                  <span className="near-count">
                    {a.value} / {a.next} · nächste Stufe {LEVEL_NAMES[a.level]}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {bests.length > 0 && (
        <section>
          <header className="stats-heading">
            <h2>Rekorde</h2>
          </header>
          <ul className="record-row">
            {bests.map((r) => (
              <li key={r.id} className="record">
                <span className="record-icon" aria-hidden>
                  {r.icon}
                </span>
                <span className="record-label">{r.label}</span>
                <strong className="record-value">{r.value}</strong>
                <span className="record-detail">{r.detail}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Trophies list={list} />

      {profile && profile.gamesAnalyzed > 0 && <WeakSpots profile={profile} />}

      <OpeningTable games={games} me={me} />
    </div>
  )
}

/** Rank from trophy points, rating curve and the key numbers. */
function PlayerCard({
  name,
  stats,
  points,
  games,
}: {
  name: string
  stats: Overview
  points: number
  games: readonly MyGame[]
}) {
  const { rank, next, progress } = rankFor(points)
  const streak =
    stats.streak > 0
      ? `${stats.streak} ${stats.streak === 1 ? 'Sieg' : 'Siege'}`
      : stats.streak < 0
        ? `${-stats.streak} ${stats.streak === -1 ? 'Niederlage' : 'Niederlagen'}`
        : '–'
  return (
    <section className="player-card">
      <div className="rank-medal" aria-hidden>
        <span>{rank.glyph}</span>
      </div>
      <div className="player-main">
        <span className="player-name">{name}</span>
        <strong className="player-rank">{rank.name}</strong>
        <div className="rank-bar" aria-label={`${points} Trophäenpunkte`}>
          <span style={{ width: `${progress * 100}%` }} />
        </div>
        <span className="rank-next">
          {next
            ? `${points} / ${next.points} Punkte bis ${next.glyph} ${next.name}`
            : `${points} Punkte · höchster Rang`}
        </span>
      </div>
      <ul className="player-modes" aria-label="Rating pro Modus">
        {playedModes(games).map((m) => (
          <li key={m.mode}>
            <span className="tile-label">{MODES.find((x) => x.id === m.mode)!.label}</span>
            <strong>{m.rating}</strong>
            <Sparkline values={ratingSeries(games, m.mode).map((p) => p.rating)} />
          </li>
        ))}
      </ul>
      <dl className="player-tiles">
        <div>
          <dt>Partien</dt>
          <dd>{stats.games}</dd>
        </div>
        <div>
          <dt>Gewinnrate</dt>
          <dd>{stats.winRate ?? '–'} %</dd>
        </div>
        <div>
          <dt>Aktuelle Serie</dt>
          <dd className={stats.streak > 0 ? 'good' : stats.streak < 0 ? 'bad' : undefined}>
            {streak}
          </dd>
        </div>
        <div>
          <dt>Beste Serie</dt>
          <dd>{stats.bestStreak}</dd>
        </div>
      </dl>
    </section>
  )
}

/** Small rating curve; the last point is marked. */
function Sparkline({ values }: { values: readonly number[] }) {
  if (values.length < 2) return <div className="sparkline sparkline-empty" />
  const W = 200
  const H = 56
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const pts = values.map((v, i) => [
    (i / (values.length - 1)) * W,
    H - 4 - ((v - min) / span) * (H - 8),
  ])
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const [lx, ly] = pts.at(-1)!
  return (
    <svg className="sparkline" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden>
      <path className="spark-area" d={`${line} L${W},${H} L0,${H} Z`} />
      <path className="spark-line" d={line} />
      <circle className="spark-dot" cx={lx} cy={ly} r="3.5" />
    </svg>
  )
}

/** Circular progress around an icon. */
function Ring({ progress, children }: { progress: number; children: React.ReactNode }) {
  return (
    <span className="ring" style={{ '--p': `${progress * 360}deg` } as React.CSSProperties}>
      <span className="ring-inner">{children}</span>
    </span>
  )
}

function Trophies({ list }: { list: readonly Achievement[] }) {
  const [show, setShow] = useState<Show>('all')
  const unlocked = list.filter((a) => a.level > 0).length
  const visible = list.filter((a) =>
    show === 'all' ? true : show === 'unlocked' ? a.level > 0 : a.next !== null,
  )
  return (
    <section>
      <header className="stats-heading">
        <h2>
          Errungenschaften{' '}
          <span className="stats-count">
            {unlocked} von {list.length}
          </span>
        </h2>
        <div className="segmented" role="group" aria-label="Anzeigen">
          {SHOW_FILTERS.map((f) => (
            <button
              key={f.id}
              className={f.id === show ? 'active' : undefined}
              aria-pressed={f.id === show}
              onClick={() => setShow(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </header>
      {CATEGORIES.map((category) => {
        const items = visible.filter((a) => a.category === category)
        if (items.length === 0) return null
        return (
          <div key={category} className="trophy-group">
            <h3>{category}</h3>
            <ul className="achievement-grid">
              {items.map((a) => (
                <AchievementCard key={a.id} achievement={a} />
              ))}
            </ul>
          </div>
        )
      })}
    </section>
  )
}

function AchievementCard({ achievement: a }: { achievement: Achievement }) {
  const hidden = a.secret && a.level === 0
  const done = a.next === null
  return (
    <li
      className={`achievement level-${a.level}${a.level === 0 ? ' locked' : ''}${done ? ' maxed' : ''}`}
    >
      <span className="badge" aria-hidden>
        <span
          className="badge-ring"
          style={{ '--p': `${a.progress * 360}deg` } as React.CSSProperties}
        />
        <span className="badge-hex">{hidden ? '?' : a.icon}</span>
      </span>
      <div className="achievement-body">
        <div className="achievement-title">
          <strong>{hidden ? 'Geheim' : a.title}</strong>
          {a.level > 0 && <span className="achievement-level">{LEVEL_NAMES[a.level - 1]}</span>}
        </div>
        <p className="achievement-goal">
          {hidden
            ? 'Wird verraten, sobald du sie freischaltest.'
            : done
              ? `Geschafft: ${a.goal}`
              : a.goal}
        </p>
        {!hidden && (
          <div className="achievement-foot">
            <span className="achievement-tiers" aria-label={`Stufe ${a.level} von ${a.levels}`}>
              {Array.from({ length: a.levels }, (_, i) => (
                <span key={i} className={`tier tier-${i + 1}${i < a.level ? ' tier-done' : ''}`} />
              ))}
            </span>
            <span className="achievement-value">{done ? a.value : `${a.value} / ${a.next}`}</span>
          </div>
        )}
      </div>
    </li>
  )
}

const PHASES = [
  { id: 'opening', label: 'Eröffnung' },
  { id: 'middlegame', label: 'Mittelspiel' },
  { id: 'endgame', label: 'Endspiel' },
] as const

/** Where the user loses points, from the analysed games (backend profile). */
function WeakSpots({ profile }: { profile: PlayerProfile }) {
  const phases = PHASES.map((p) => ({ ...p, stats: profile.phases[p.id] }))
  const worst = Math.max(0.1, ...phases.map((p) => p.stats.averageWinPercentLoss ?? 0))
  const weakest = [...phases].sort(
    (a, b) => (b.stats.averageWinPercentLoss ?? 0) - (a.stats.averageWinPercentLoss ?? 0),
  )[0]
  const motifs = [...profile.motifs].sort((a, b) => b.missed - a.missed).slice(0, 6)
  const tt = profile.timeTrouble
  const rate = (errors: number, moves: number) => (moves ? (errors / moves) * 100 : 0)
  const inTrouble = rate(tt.errors, tt.moves)
  const otherwise = rate(tt.errorsOtherwise, tt.movesOtherwise)

  return (
    <section>
      <header className="stats-heading">
        <h2>Wo du Punkte liegen lässt</h2>
        <span className="stats-count">
          aus {profile.gamesAnalyzed} analysierten Partien
          {profile.averageAccuracy != null &&
            ` · Ø ${profile.averageAccuracy.toFixed(1)} % Genauigkeit`}
        </span>
      </header>
      <div className="weak-grid">
        <article className="weak-card">
          <h3>Partiephasen</h3>
          <p className="weak-lead">
            Am meisten verlierst du im <strong>{weakest.label}</strong>.
          </p>
          {phases.map((p) => (
            <div key={p.id} className={`phase${p.id === weakest.id ? ' phase-worst' : ''}`}>
              <span>{p.label}</span>
              <span className="phase-bar">
                <span
                  style={{ width: `${((p.stats.averageWinPercentLoss ?? 0) / worst) * 100}%` }}
                />
              </span>
              <span className="phase-value">
                {(p.stats.averageWinPercentLoss ?? 0).toFixed(1)} %
              </span>
            </div>
          ))}
          <p className="weak-note">Ø verlorene Gewinnchance pro Zug</p>
        </article>

        <article className="weak-card">
          <h3>Verpasste Taktik</h3>
          {motifs.length === 0 ? (
            <p className="weak-lead">Noch keine verpassten Motive erkannt.</p>
          ) : (
            <>
              <p className="weak-lead">
                Trainiere zuerst <strong>{motifName(motifs[0].motif)}</strong>.
              </p>
              <ul className="motif-list">
                {motifs.map((m) => (
                  <li key={m.motif}>
                    <span>{motifName(m.motif)}</span>
                    <span className="motif-count">{m.missed}×</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </article>

        <article className="weak-card">
          <h3>Zeitnot</h3>
          <p className="weak-lead">
            {tt.moves === 0
              ? 'Kaum Züge in Zeitnot, sehr gut.'
              : inTrouble > otherwise * 1.5
                ? 'In Zeitnot patzt du deutlich öfter. Teil dir die Uhr besser ein.'
                : 'Zeitnot wirft dich kaum aus der Bahn.'}
          </p>
          <div className="tt-compare">
            <div>
              <strong className="bad">{inTrouble.toFixed(0)} %</strong>
              <span>Fehler in Zeitnot</span>
            </div>
            <div>
              <strong>{otherwise.toFixed(0)} %</strong>
              <span>Fehler sonst</span>
            </div>
            <div>
              <strong>{tt.gamesLostOnTime}</strong>
              <span>auf Zeit verloren</span>
            </div>
          </div>
        </article>
      </div>
    </section>
  )
}

function OpeningTable({ games, me }: { games: readonly GameSummary[]; me: string }) {
  const [color, setColor] = useState<Color | 'all'>('all')
  const [open, setOpen] = useState<string | null>(null)
  const [variation, setVariation] = useState<string | null>(null)
  const toggle = (family: string) => {
    setOpen(open === family ? null : family)
    setVariation(null)
  }
  const rows = useMemo(
    () => openingStats(games, me, color === 'all' ? undefined : color),
    [games, me, color],
  )

  return (
    <section>
      <header className="stats-heading">
        <h2>Deine Eröffnungen</h2>
        <div className="segmented" role="group" aria-label="Farbe">
          {COLOR_FILTERS.map((f) => (
            <button
              key={f.id}
              className={f.id === color ? 'active' : undefined}
              aria-pressed={f.id === color}
              onClick={() => setColor(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </header>

      {rows.length === 0 ? (
        <p className="hint">Mit dieser Farbe gibt es noch keine Partien.</p>
      ) : (
        <table className="opening-table">
          <thead>
            <tr>
              <th>Eröffnung</th>
              <th className="num">Partien</th>
              <th>Siege, Remis, Niederlagen</th>
              <th className="num">Gewinnrate</th>
              <th className="num">Zuletzt</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const expanded = open === row.family
              const named = row.variations.filter((v) => v.name)
              return (
                <Fragment key={row.family}>
                  <tr
                    className={`opening-row${expanded ? ' expanded' : ''}`}
                    onClick={() => toggle(row.family)}
                  >
                    <td>
                      <span className="opening-cell">
                        <span className="chevron" aria-hidden>
                          ›
                        </span>
                        <button
                          className="opening-toggle"
                          aria-expanded={expanded}
                          onClick={(e) => {
                            e.stopPropagation()
                            toggle(row.family)
                          }}
                        >
                          {row.family}
                        </button>
                      </span>
                    </td>
                    <td className="num">{row.games}</td>
                    <td>
                      <ResultBar record={row} />
                    </td>
                    <td className="num">
                      <WinRate record={row} />
                    </td>
                    <td className="num muted">{dateFormat.format(new Date(row.lastPlayed))}</td>
                  </tr>
                  {expanded && (
                    <tr className="theory-row">
                      <td colSpan={5}>
                        <TheoryPanel family={row.family} variation={variation} />
                      </td>
                    </tr>
                  )}
                  {expanded &&
                    named.length > 0 &&
                    row.variations.map((v) => (
                      <tr
                        key={v.name ?? ''}
                        className={`variation-row${v.name && v.name === variation ? ' selected' : ''}`}
                        onClick={() => v.name && setVariation(v.name === variation ? null : v.name)}
                      >
                        <td>
                          {v.name ? (
                            <button className="opening-toggle" aria-pressed={v.name === variation}>
                              {v.name}
                            </button>
                          ) : (
                            'ohne Variante'
                          )}
                        </td>
                        <td className="num">{v.games}</td>
                        <td>
                          <ResultBar record={v} />
                        </td>
                        <td className="num">
                          <WinRate record={v} />
                        </td>
                        <td />
                      </tr>
                    ))}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      )}
    </section>
  )
}

function ResultBar({ record }: { record: Record3 }) {
  const { games, wins, draws, losses } = record
  const pct = (n: number) => `${(n / games) * 100}%`
  return (
    <span className="result-bar" title={`${wins} Siege, ${draws} Remis, ${losses} Niederlagen`}>
      <span className="result-win" style={{ width: pct(wins) }} />
      <span className="result-draw" style={{ width: pct(draws) }} />
      <span className="result-loss" style={{ width: pct(losses) }} />
    </span>
  )
}

function WinRate({ record }: { record: Record3 }) {
  const rate = winRate(record) ?? 0
  const tone = rate >= 60 ? 'good' : rate < 40 ? 'bad' : 'even'
  return <span className={`win-rate rate-${tone}`}>{rate} %</span>
}

/** Opening theory for the open row: idea, main line, plans, rule of thumb. */
function TheoryPanel({ family, variation }: { family: string; variation: string | null }) {
  const t = theoryFor(family, variation)
  if (!t) {
    return (
      <div className="theory">
        <p className="theory-idea">
          Zu dieser Eröffnung gibt es noch keine Theorie-Linie. Sobald das Backend jede Eröffnung
          selbst erkennt und ihre Linie liefert (Issue #73), lässt sie sich hier abspielen.
        </p>
      </div>
    )
  }
  return (
    <div className="theory">
      <div className="theory-main">
        <h4>{variation && t.variationIdea ? variation : family}</h4>
        <p className="theory-idea">{t.variationIdea ?? t.idea}</p>
        {t.variationIdea && <p className="theory-family">{t.idea}</p>}
        <p className="theory-line" aria-label="Hauptlinie">
          {t.line.map((san, i) => (
            <span key={i}>
              {i % 2 === 0 && <span className="theory-num">{i / 2 + 1}.</span>}
              {san}{' '}
            </span>
          ))}
        </p>
      </div>
      <dl className="theory-plans">
        <div>
          <dt>Plan für Weiß</dt>
          <dd>{t.white}</dd>
        </div>
        <div>
          <dt>Plan für Schwarz</dt>
          <dd>{t.black}</dd>
        </div>
        <div className="theory-remember">
          <dt>Merke</dt>
          <dd>{t.remember}</dd>
        </div>
      </dl>
      <OpeningPlayer line={t.line} title={variation && t.variationIdea ? variation : family} />
      {!variation && <p className="theory-hint">Tipp: Klick auf eine Variante für ihre Idee.</p>}
    </div>
  )
}
