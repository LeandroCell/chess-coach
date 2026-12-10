import { Fragment, useMemo, useState } from 'react'
import type { Color, GameSummary } from '../api/schema.gen.ts'
import { homePlayer } from '../games/gameList.ts'
import { myUsername } from '../settings/settings.ts'
import { useSettings } from '../settings/useSettings.ts'
import { achievements, type Achievement } from './achievements.ts'
import { openingStats, winRate, type Record3 } from './openingStats.ts'
import { useAllGames } from './useAllGames.ts'
import './stats.css'

const LEVEL_NAMES = ['Bronze', 'Silber', 'Gold', 'Platin', 'Diamant']

const COLOR_FILTERS: { id: Color | 'all'; label: string }[] = [
  { id: 'all', label: 'Alle' },
  { id: 'white', label: 'Mit Weiß' },
  { id: 'black', label: 'Mit Schwarz' },
]

const dateFormat = new Intl.DateTimeFormat('de-DE', {
  day: '2-digit',
  month: '2-digit',
  year: '2-digit',
})

/** Achievements like on chess.com, plus every opening the user played with its win rate. */
export function AchievementsPage() {
  const load = useAllGames()
  const { settings } = useSettings()

  if (load.kind === 'loading') return <p className="hint">Partien werden geladen …</p>
  if (load.kind === 'error') return <p className="stats-error">{load.message}</p>

  const me = homePlayer(load.games, myUsername(settings) ?? undefined)
  if (!me) {
    return (
      <p className="hint">
        Trag in den Einstellungen deinen Chess.com-Namen ein, dann zählen die Partien für dich.
      </p>
    )
  }
  return <Stats games={load.games} me={me} />
}

function Stats({ games, me }: { games: readonly GameSummary[]; me: string }) {
  const list = useMemo(() => achievements(games, me), [games, me])
  const unlocked = list.filter((a) => a.level > 0).length

  return (
    <div className="stats">
      <section>
        <header className="stats-heading">
          <h2>Errungenschaften</h2>
          <span className="stats-count">
            {unlocked} von {list.length} freigeschaltet
          </span>
        </header>
        <ul className="achievement-grid">
          {list.map((a) => (
            <AchievementCard key={a.id} achievement={a} />
          ))}
        </ul>
      </section>

      <OpeningTable games={games} me={me} />
    </div>
  )
}

function AchievementCard({ achievement: a }: { achievement: Achievement }) {
  const done = a.next === null
  const progress = done ? 100 : Math.min(100, (a.value / a.next!) * 100)
  return (
    <li className={`achievement level-${a.level}${a.level === 0 ? ' locked' : ''}`}>
      <span className="achievement-icon" aria-hidden>
        {a.icon}
      </span>
      <div className="achievement-body">
        <div className="achievement-title">
          <strong>{a.title}</strong>
          {a.level > 0 && <span className="achievement-level">{LEVEL_NAMES[a.level - 1]}</span>}
        </div>
        <p className="achievement-goal">{done ? `Geschafft: ${a.goal}` : a.goal}</p>
        <div className="achievement-progress" aria-hidden>
          <span style={{ width: `${progress}%` }} />
        </div>
        <div className="achievement-foot">
          <span className="achievement-tiers" aria-label={`Stufe ${a.level} von ${a.levels}`}>
            {Array.from({ length: a.levels }, (_, i) => (
              <span key={i} className={i < a.level ? 'tier tier-done' : 'tier'} />
            ))}
          </span>
          <span className="achievement-value">{done ? a.value : `${a.value} / ${a.next}`}</span>
        </div>
      </div>
    </li>
  )
}

function OpeningTable({ games, me }: { games: readonly GameSummary[]; me: string }) {
  const [color, setColor] = useState<Color | 'all'>('all')
  const [open, setOpen] = useState<string | null>(null)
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
              const canExpand = row.variations.some((v) => v.name)
              return (
                <Fragment key={row.family}>
                  <tr
                    className={`opening-row${expanded ? ' expanded' : ''}`}
                    onClick={() => canExpand && setOpen(expanded ? null : row.family)}
                  >
                    <td>
                      <span className="opening-cell">
                        <span className={`chevron${canExpand ? '' : ' chevron-none'}`} aria-hidden>
                          ›
                        </span>
                        {canExpand ? (
                          <button
                            className="opening-toggle"
                            aria-expanded={expanded}
                            onClick={(e) => {
                              e.stopPropagation()
                              setOpen(expanded ? null : row.family)
                            }}
                          >
                            {row.family}
                          </button>
                        ) : (
                          row.family
                        )}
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
                  {expanded &&
                    row.variations.map((v) => (
                      <tr key={v.name ?? ''} className="variation-row">
                        <td>{v.name ?? 'ohne Variante'}</td>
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
