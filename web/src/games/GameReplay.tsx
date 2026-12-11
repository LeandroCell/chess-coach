import type { DrawShape } from '@lichess-org/chessground/draw'
import type { Key } from '@lichess-org/chessground/types'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { AnalysisProgress } from '../analysis/AnalysisProgress.tsx'
import { AnalysisSummary } from '../analysis/AnalysisSummary.tsx'
import { qualityAt } from '../analysis/moveQuality.ts'
import { EvalBar } from '../analysis/EvalBar.tsx'
import { EvalCurve } from '../analysis/EvalCurve.tsx'
import { evalAt } from '../analysis/evalBar.ts'
import { RetryPanel } from '../analysis/RetryPanel.tsx'
import { retrySpots, type RetrySpot } from '../analysis/retry.ts'
import { useAnalysis } from '../analysis/useAnalysis.ts'
import { useRetry } from '../analysis/useRetry.ts'
import { useEvaluation } from '../analysis/useEvaluation.ts'
import { api, errorMessage } from '../api/client.ts'
import type { GameDetail } from '../api/schema.gen.ts'
import { ChessBoard } from '../board/ChessBoard.tsx'
import { PromotionPicker } from '../board/PromotionPicker.tsx'
import type { Side } from '../board/game.ts'
import { MoveList, MoveNav } from '../board/MoveList.tsx'
import { PlayerBar } from '../board/PlayerBar.tsx'
import { WinCelebration } from '../board/WinCelebration.tsx'
import '../board/play.css'
import { perspective, terminationLabel, timeControlLabel } from './gameList.ts'
import { formatSan } from '../settings/settings.ts'
import { useSettings } from '../settings/useSettings.ts'
import { useMe } from './useMe.ts'
import { OpeningLabel } from './OpeningLabel.tsx'
import {
  clocksAt,
  fenAt,
  formatClock,
  formatSpent,
  lastMoveAt,
  positionsOf,
  startSeconds,
} from './replay.ts'

const OUTCOME_TEXT = { win: 'Sieg', loss: 'Niederlage', draw: 'Remis', unknown: 'Offen' }

type Load =
  { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; game: GameDetail }

/** Loads one imported game and replays it move by move. */
export function GameReplay({ gameId, onBack }: { gameId: string; onBack: () => void }) {
  const [load, setLoad] = useState<Load>({ kind: 'loading' })

  useEffect(() => {
    let cancelled = false
    api
      .GET('/api/games/{gameId}', { params: { path: { gameId } } })
      .then(({ data, error }) => {
        if (cancelled) return
        setLoad(
          data ? { kind: 'ready', game: data } : { kind: 'error', message: errorMessage(error) },
        )
      })
      .catch(() => !cancelled && setLoad({ kind: 'error', message: 'Server nicht erreichbar' }))
    return () => {
      cancelled = true
    }
  }, [gameId])

  if (load.kind !== 'ready') {
    return (
      <section>
        <button onClick={onBack}>← Zurück zur Liste</button>
        <p className={load.kind === 'error' ? 'games-error' : 'hint'}>
          {load.kind === 'error' ? `Partie konnte nicht geladen werden: ${load.message}` : 'Lädt …'}
        </p>
      </section>
    )
  }
  return <ReplayView key={load.game.id} game={load.game} onBack={onBack} />
}

function ReplayView({ game, onBack }: { game: GameDetail; onBack: () => void }) {
  const [ply, setPly] = useState(0)
  const { settings } = useSettings()
  const me = useMe()
  const side = perspective(game, me.name)
  const [orientation, setOrientation] = useState<Side>(side?.myColor ?? 'white')

  const { moves, initialFen } = game
  // Every position once per game, so stepping through it costs nothing.
  const positions = useMemo(() => positionsOf(initialFen, moves), [initialFen, moves])
  const { material, turn, inCheck } = positions[ply]
  const clocks = clocksAt(moves, ply, startSeconds(game.timeControl))
  const lastMove = useMemo(() => lastMoveAt(moves, ply), [moves, ply])
  const atEnd = ply === moves.length
  const analysis = useAnalysis(game.id, moves.length)
  // Celebrate once per opened game, when the final position of a won game is reached.
  const [celebrated, setCelebrated] = useState(false)
  const endCelebration = useCallback(() => setCelebrated(true), [])
  const celebrate = settings.winCelebration && atEnd && side?.outcome === 'win' && !celebrated

  // Retry mode: replay your own mistakes and look for the better move.
  const myColor = side?.myColor
  const spots = useMemo<RetrySpot[]>(
    () =>
      analysis.kind === 'ready' && myColor
        ? retrySpots(analysis.analysis, initialFen, moves, myColor)
        : [],
    [analysis, myColor, initialFen, moves],
  )
  const [retrying, setRetrying] = useState(false)
  const fmt = useCallback((san: string) => formatSan(san, settings.notation), [settings.notation])
  const retry = useRetry(spots, fmt)
  const startRetry = () => {
    // Start at the mistake on screen if there is one, else at the first.
    const here = spots.findIndex((s) => s.ply === ply || s.ply === ply + 1)
    retry.goTo(Math.max(0, here))
    setOrientation(side?.myColor ?? 'white')
    setRetrying(true)
  }
  const exitRetry = () => {
    if (retry.spot) setPly(retry.spot.ply - 1)
    setRetrying(false)
  }
  const select = (p: number) => {
    setRetrying(false)
    setPly(p)
  }

  const bar = (color: Side) => {
    const clock = clocks[color]
    return (
      <PlayerBar
        name={game[color].username}
        rating={game[color].rating}
        side={color}
        captured={material.captured[color]}
        lead={material.lead[color]}
        active={!atEnd && turn === color}
        clock={clock == null ? undefined : formatClock(clock)}
      />
    )
  }

  // The eval bar would give the answer away while you look for the move.
  const showEval = settings.showEvalBar && !retrying
  // The full game analysis if there is one, else a quick evaluation of the shown position.
  const fen = fenAt(initialFen, moves, ply)
  const live = useEvaluation(showEval && analysis.kind !== 'ready' ? fen : null)
  const evalPoint = analysis.kind === 'ready' ? evalAt(analysis.analysis, ply) : live.point

  // Engine's best move in the shown position, as an arrow (it is stored with the next move).
  const bestNext = analysis.kind === 'ready' ? analysis.analysis.moves[ply]?.bestMove : undefined
  const shapes = useMemo<DrawShape[]>(
    () =>
      settings.showBestMove && bestNext
        ? [
            {
              orig: bestNext.uci.slice(0, 2) as Key,
              dest: bestNext.uci.slice(2, 4) as Key,
              brush: 'green',
            },
          ]
        : [],
    [settings.showBestMove, bestNext],
  )

  return (
    <section className="play play-replay">
      <aside className="play-panel replay-analysis" aria-label="Analyse">
        <header className="panel-header">Analyse</header>
        {retrying ? (
          <RetryPanel
            retry={retry}
            spots={spots}
            gameId={game.id}
            analysis={analysis.kind === 'ready' ? analysis.analysis : null}
            onExit={exitRetry}
          />
        ) : analysis.kind === 'ready' ? (
          <>
            {spots.length > 0 && (
              <button className="retry-start hint-button" onClick={startRetry}>
                🔁 Fehler nachspielen ({spots.length})
              </button>
            )}
            <AnalysisSummary
              game={game}
              analysis={analysis.analysis}
              ply={ply}
              myColor={side?.myColor}
            />
          </>
        ) : (
          <AnalysisProgress load={analysis} />
        )}
      </aside>

      <div className={`play-board-column${showEval ? ' with-eval' : ''}`}>
        {bar(orientation === 'white' ? 'black' : 'white')}
        <div className="board-row">
          {showEval && (
            <EvalBar
              point={evalPoint}
              turn={turn}
              orientation={orientation}
              emptyHint={live.error ?? 'Bewertung lädt …'}
            />
          )}
          <div className="play-board">
            {retrying ? (
              <ChessBoard
                key={`retry${retry.pending ? '-promoting' : ''}`}
                fen={retry.fen}
                orientation={orientation}
                turnColor={retry.turn}
                lastMove={retry.lastMove}
                inCheck={retry.inCheck}
                dests={retry.dests}
                onMove={retry.move}
                shapes={retry.shapes}
              />
            ) : (
              <ChessBoard
                fen={fen}
                orientation={orientation}
                turnColor={turn}
                lastMove={lastMove}
                inCheck={inCheck}
                shapes={shapes}
              />
            )}
            {retrying && retry.pending && retry.spot && (
              <PromotionPicker
                square={retry.pending.to}
                color={retry.spot.color}
                orientation={orientation}
                onPick={retry.promote}
                onCancel={retry.cancelPromotion}
              />
            )}
            {celebrate && !retrying && side && (
              <WinCelebration
                title="Sieg!"
                subtitle={`${terminationLabel(game.termination)} gegen ${side.opponent.username}`}
                onDone={endCelebration}
              />
            )}
          </div>
        </div>
        {bar(orientation)}
        {analysis.kind === 'ready' && (
          <EvalCurve analysis={analysis.analysis} ply={ply} onSelect={select} />
        )}
      </div>

      <aside className="play-panel replay-moves">
        <header className="panel-header replay-header">
          <button className="replay-back" onClick={onBack} aria-label="Zurück zur Liste">
            ←
          </button>
          <span>
            {side
              ? `gegen ${side.opponent.username}`
              : `${game.white.username} – ${game.black.username}`}
          </span>
        </header>

        <p className="panel-opening">
          <OpeningLabel name={game.opening.name} />
        </p>
        <p className="replay-meta">
          {side && (
            <span className={`replay-outcome outcome-${side.outcome}`}>
              {OUTCOME_TEXT[side.outcome]}
            </span>
          )}
          {terminationLabel(game.termination)} · {timeControlLabel(game.timeControl)} ·{' '}
          {new Date(game.playedAt).toLocaleDateString('de-DE')}
        </p>

        <div className="panel-moves">
          <MoveList
            moves={moves}
            ply={ply}
            onSelect={select}
            mark={analysis.kind === 'ready' ? (p) => qualityAt(analysis.analysis, p) : undefined}
            note={(p) => {
              if (!settings.showMoveTimes) return undefined
              const spent = moves[p - 1]?.timeSpentSeconds
              return spent == null ? undefined : formatSpent(spent)
            }}
          />
        </div>

        <MoveNav
          ply={ply}
          last={moves.length}
          onSelect={select}
          onFlip={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}
        />

        {game.url && (
          <div className="panel-actions">
            <a className="replay-link" href={game.url} target="_blank" rel="noreferrer">
              Auf Chess.com ansehen ↗
            </a>
          </div>
        )}
      </aside>
    </section>
  )
}
