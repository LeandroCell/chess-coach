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
import {
  nextSort,
  openingStats,
  sortOpenings,
  winRate,
  type OpeningSort,
  type OpeningSortKey,
  type Record3,
  bookLineFor,
} from './openingStats.ts'
import { overview, records, type Overview } from './records.ts'
import { useAllGames } from './useAllGames.ts'
import { useProfile } from './useProfile.ts'
import { ProfileInsights, type InsightActions } from '../profile/ProfileInsights.tsx'
import { catalogFor } from './openingCatalog.ts'
import { OpeningPlayer } from './OpeningPlayer.tsx'
import { OpeningTrainer } from './OpeningTrainer.tsx'
import { Sparkline } from './Sparkline.tsx'
import { theoryFor } from './openingTheory.ts'
import { RatingSection } from './RatingSection.tsx'
import { MODES, playedModes, ratingSeries } from './ratings.ts'
import { usePuzzleLog } from '../puzzles/puzzleHistory.ts'
import { PuzzleStats } from '../puzzles/PuzzleStats.tsx'
import { puzzleAchievements } from '../puzzles/puzzleStats.ts'
import './stats.css'

const CATEGORIES: Category[] = ['Siege', 'Ausdauer', 'Stil', 'Präzision', 'Puzzles', 'Geheim']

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
export function AchievementsPage({ actions }: { actions: InsightActions }) {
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
  return <Stats games={load.games} me={me} profile={profile} actions={actions} />
}

function Stats({
  games,
  me,
  profile,
  actions,
}: {
  games: readonly GameSummary[]
  me: string
  profile: PlayerProfile | null
  actions: InsightActions
}) {
  const mine = useMemo(() => myGames(games, me), [games, me])
  // From the backend's puzzle history, else this browser's own log.
  const puzzleLog = usePuzzleLog()
  const list = useMemo(
    () => [...achievements({ games: mine, profile }), ...puzzleAchievements(puzzleLog)],
    [mine, profile, puzzleLog],
  )
  const stats = useMemo(() => overview(mine, profile), [mine, profile])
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

      <section>
        <header className="stats-heading">
          <h2>Puzzles</h2>
          <span className="stats-count">gezählt in diesem Browser</span>
        </header>
        <PuzzleStats log={puzzleLog} onTrain={actions.onTrain} />
      </section>

      {profile && profile.gamesAnalyzed > 0 && (
        <section>
          <header className="stats-heading">
            <h2>Wo du Punkte liegen lässt</h2>
            <span className="stats-count">aus der Stockfish-Analyse deiner Partien</span>
          </header>
          <ProfileInsights profile={profile} mode="full" actions={actions} />
        </section>
      )}

      <OpeningTable games={games} me={me} />
      <section>
        <header className="stats-heading">
          <h2>Eröffnungstrainer</h2>
          <span className="stats-count">
            Jede bekannte Eröffnung und Variante, 10 Züge tief – falsche Züge werden zurückgesetzt
          </span>
        </header>
        <div className="insight-card">
          <OpeningTrainer />
        </div>
      </section>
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
        <strong className="achievement-title">{hidden ? 'Geheim' : a.title}</strong>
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
            {a.level > 0 && <span className="achievement-level">{LEVEL_NAMES[a.level - 1]}</span>}
            <span className="achievement-value">{done ? a.value : `${a.value} / ${a.next}`}</span>
          </div>
        )}
      </div>
    </li>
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
  /** null = most played first (the default order). */
  const [sort, setSort] = useState<OpeningSort | null>(null)
  const rows = useMemo(() => {
    const stats = openingStats(games, me, color === 'all' ? undefined : color)
    return sort ? sortOpenings(stats, sort) : stats
  }, [games, me, color, sort])
  const header = (key: OpeningSortKey, label: string, num = false) => {
    const active = sort?.key === key
    return (
      <th
        className={num ? 'num' : undefined}
        aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
      >
        <button
          className={active ? 'sort-head sort-active' : 'sort-head'}
          onClick={() => setSort(nextSort(sort, key))}
        >
          {label}
          <span className="sort-arrow" aria-hidden>
            {active ? (sort.dir === 'asc' ? '▲' : '▼') : '↕'}
          </span>
        </button>
      </th>
    )
  }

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
              {header('name', 'Eröffnung')}
              {header('games', 'Partien', true)}
              {header('results', 'Siege, Remis, Niederlagen')}
              {header('rate', 'Gewinnrate', true)}
              {header('last', 'Zuletzt', true)}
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
                        <TheoryPanel
                          family={row.family}
                          variation={variation}
                          bookLine={bookLineFor(games, row.family, variation)}
                        />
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

/** A line in move-number notation, e.g. "1.e4 e5 2.Nf3". */
function MainLine({ line }: { line: readonly string[] }) {
  return (
    <p className="theory-line" aria-label="Hauptlinie">
      {line.map((san, i) => (
        <span key={i}>
          {i % 2 === 0 && <span className="theory-num">{i / 2 + 1}.</span>}
          {san}{' '}
        </span>
      ))}
    </p>
  )
}

/** Opening theory for the open row: idea, main line, plans, rule of thumb. */
function TheoryPanel({
  family,
  variation,
  bookLine,
}: {
  family: string
  variation: string | null
  /** Book moves the backend matched in the games (Lichess opening list). */
  bookLine: readonly string[]
}) {
  const t = theoryFor(family, variation)
  const [mode, setMode] = useState<'play' | 'train'>('play')
  const known = catalogFor(family, variation)
  const modes = (
    <div className="segmented theory-modes" role="group" aria-label="Modus">
      {(
        [
          ['play', '▶ Abspielen'],
          ['train', '🎯 Trainieren'],
        ] as const
      ).map(([id, label]) => (
        <button
          key={id}
          className={mode === id ? 'active' : undefined}
          aria-pressed={mode === id}
          onClick={() => setMode(id)}
        >
          {label}
        </button>
      ))}
    </div>
  )
  if (!t) {
    // No hand-written theory: the line from the Lichess opening list, if the backend matched one.
    const title = variation ?? family
    return (
      <div className="theory">
        {bookLine.length > 0 && (
          <div className="theory-main">
            <h4>{title}</h4>
            <p className="theory-idea">
              Zu dieser Eröffnung gibt es noch keine eigene Erklärung. Die Buchzüge stammen aus der
              Lichess-Eröffnungsliste, danach spielt Stockfish weiter.
            </p>
            <MainLine line={bookLine} />
          </div>
        )}
        {bookLine.length === 0 && (
          <p className="theory-idea">
            Zu dieser Eröffnung gibt es noch keine Erklärung. Im Trainer kannst du jede bekannte
            Eröffnung und Variante üben.
          </p>
        )}
        <div className="theory-full">
          {bookLine.length > 0 && modes}
          {bookLine.length > 0 && mode === 'play' ? (
            <OpeningPlayer line={bookLine} title={title} />
          ) : (
            <OpeningTrainer initial={known} />
          )}
        </div>
      </div>
    )
  }
  return (
    <div className="theory">
      <div className="theory-main">
        <h4>{variation && t.variationIdea ? variation : family}</h4>
        <p className="theory-idea">{t.variationIdea ?? t.idea}</p>
        {t.variationIdea && <p className="theory-family">{t.idea}</p>}
        <MainLine line={t.line} />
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
      <div className="theory-full">
        {modes}
        {mode === 'play' ? (
          <OpeningPlayer line={t.line} title={variation && t.variationIdea ? variation : family} />
        ) : (
          <OpeningTrainer initial={known} />
        )}
      </div>
      {!variation && <p className="theory-hint">Tipp: Klick auf eine Variante für ihre Idee.</p>}
    </div>
  )
}
