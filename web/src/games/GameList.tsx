import { useCallback, useEffect, useState } from 'react'
import { api, errorMessage } from '../api/client.ts'
import type { GameSummary } from '../api/schema.gen.ts'
import {
  homePlayer,
  moveCount,
  perspective,
  terminationLabel,
  timeControlLabel,
  type Outcome,
} from './gameList.ts'
import { myUsername } from '../settings/settings.ts'
import { useSettings } from '../settings/useSettings.ts'
import './games.css'
import { OpeningLabel } from './OpeningLabel.tsx'

const PAGE_SIZE = 50

const OUTCOME_LABEL: Record<Outcome, string> = {
  win: 'Sieg',
  loss: 'Niederlage',
  draw: 'Remis',
  unknown: 'offen',
}

const TIME_CLASS_LABEL: Record<GameSummary['timeClass'], string> = {
  bullet: 'Bullet',
  blitz: 'Blitz',
  rapid: 'Rapid',
  daily: 'Täglich',
}

const dateFormat = new Intl.DateTimeFormat('de-DE', {
  day: '2-digit',
  month: '2-digit',
  year: '2-digit',
})

type Load = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready' }

/** The imported games, newest first, seen from the player's side. */
export function GameList({ onOpen }: { onOpen: (gameId: string) => void }) {
  const { settings } = useSettings()
  const [games, setGames] = useState<GameSummary[]>([])
  const [total, setTotal] = useState(0)
  const [load, setLoad] = useState<Load>({ kind: 'loading' })

  const fetchPage = useCallback(async (offset: number) => {
    setLoad({ kind: 'loading' })
    const { data, error } = await api
      .GET('/api/games', { params: { query: { limit: PAGE_SIZE, offset } } })
      .catch(() => ({ data: undefined, error: { detail: 'Server nicht erreichbar' } }))
    if (!data) {
      setLoad({ kind: 'error', message: errorMessage(error) })
      return
    }
    setGames((current) => (offset === 0 ? data.items : [...current, ...data.items]))
    setTotal(data.total)
    setLoad({ kind: 'ready' })
  }, [])

  useEffect(() => {
    // Initial load; fetchPage only updates state after the request finishes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchPage(0)
  }, [fetchPage])

  const me = homePlayer(games, myUsername(settings) ?? undefined)
  const views = games.map((game) => ({ game, side: perspective(game, me) }))
  const count = (outcome: Outcome) => views.filter((v) => v.side?.outcome === outcome).length

  const wins = count('win')
  const losses = count('loss')
  const draws = count('draw')
  const decided = wins + losses + draws

  return (
    <section className="games">
      <div className="games-summary">
        <div className="games-summary-text">
          <span>
            <strong>{total}</strong> {total === 1 ? 'Partie' : 'Partien'}
          </span>
          {me && decided > 0 && (
            <span className="muted">
              <span className="text-win">{wins} Siege</span> ·{' '}
              <span className="text-loss">{losses} Niederlagen</span> · {draws} Remis ·{' '}
              {Math.round((wins / decided) * 100)} % gewonnen
            </span>
          )}
        </div>
        {me && decided > 0 && (
          <div className="score-bar" aria-hidden>
            <span className="score-win" style={{ flexGrow: wins }} />
            <span className="score-draw" style={{ flexGrow: draws }} />
            <span className="score-loss" style={{ flexGrow: losses }} />
          </div>
        )}
      </div>

      {load.kind === 'error' && (
        <p className="games-error">Partien konnten nicht geladen werden: {load.message}</p>
      )}

      {games.length === 0 && load.kind === 'ready' && (
        <p className="hint">Noch keine Partien importiert.</p>
      )}

      {games.length > 0 && (
        <ul className="game-rows">
          {views.map(({ game, side }) => {
            const outcome = side?.outcome ?? 'unknown'
            return (
              <li
                key={game.id}
                className={`game-row outcome-${outcome}`}
                role="button"
                tabIndex={0}
                onClick={() => onOpen(game.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    onOpen(game.id)
                  }
                }}
              >
                <span className="game-result">{side ? OUTCOME_LABEL[outcome] : game.result}</span>

                <div className="game-main">
                  <div className="game-players">
                    {side ? (
                      <>
                        <span
                          className={`color-dot color-${side.myColor}`}
                          title={`Du hattest ${side.myColor === 'white' ? 'Weiß' : 'Schwarz'}`}
                        />
                        <span className="vs">gegen</span>
                        <strong>{side.opponent.username}</strong>
                        <span className="rating">{side.opponent.rating ?? '–'}</span>
                      </>
                    ) : (
                      <strong>
                        {game.white.username} – {game.black.username}
                      </strong>
                    )}
                  </div>
                  <div className="game-opening">
                    <OpeningLabel name={game.opening.name} />
                  </div>
                </div>

                <div className="game-meta">
                  <div>{dateFormat.format(new Date(game.playedAt))}</div>
                  <div className="muted">
                    {TIME_CLASS_LABEL[game.timeClass]} {timeControlLabel(game.timeControl)} ·{' '}
                    {terminationLabel(game.termination)} · {moveCount(game.plyCount)} Züge
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {load.kind === 'loading' && <p className="hint">Lädt …</p>}

      {load.kind === 'ready' && games.length < total && (
        <button onClick={() => void fetchPage(games.length)}>Weitere Partien laden</button>
      )}
    </section>
  )
}
