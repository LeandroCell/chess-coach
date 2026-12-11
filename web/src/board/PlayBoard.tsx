import type { DrawShape } from '@lichess-org/chessground/draw'
import type { Key } from '@lichess-org/chessground/types'
import type { Square } from 'chess.js'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { EvalBar } from '../analysis/EvalBar.tsx'
import { formatEvalSigned, type EvalPoint } from '../analysis/evalBar.ts'
import { evaluatePosition } from '../analysis/evaluate.ts'
import type { PositionEvaluation } from '../api/schema.gen.ts'
import { formatSan } from '../settings/settings.ts'
import { useEvaluation } from '../analysis/useEvaluation.ts'
import { useSettings } from '../settings/useSettings.ts'
import { ChessBoard } from './ChessBoard.tsx'
import { PromotionPicker } from './PromotionPicker.tsx'
import { engineProblem, freeMove, loose, type FreeStep } from './freeMove.ts'
import {
  gameStatus,
  legalDests,
  materialInfo,
  needsPromotion,
  replay,
  toSide,
  type GameStatus,
  type PromotionPiece,
  type Side,
} from './game.ts'
import { MoveList, MoveNav } from './MoveList.tsx'
import { detectOpening } from './openings.ts'
import '../games/opening.css'
import { PlayerBar } from './PlayerBar.tsx'
import { fenWithSideToMove } from './sideToMove.ts'
import { WinCelebration } from './WinCelebration.tsx'
import './play.css'

const sideName = (side: Side) => (side === 'white' ? 'Weiß' : 'Schwarz')
const other = (side: Side): Side => (side === 'white' ? 'black' : 'white')

function statusText(status: GameStatus): string {
  switch (status.kind) {
    case 'playing':
      return `${sideName(status.turn)} ist am Zug${status.inCheck ? ' – Schach!' : ''}`
    case 'checkmate':
      return `Schachmatt – ${sideName(status.winner)} gewinnt`
    case 'draw':
      return `Remis (${
        {
          stalemate: 'Patt',
          'insufficient material': 'zu wenig Material',
          'threefold repetition': 'dreifache Wiederholung',
          '50-move rule': '50-Züge-Regel',
        }[status.reason]
      })`
  }
}

/**
 * Free play on our own board: both sides are moved by hand, chess.js checks legality.
 * Earlier positions can be viewed; a move played there continues the game from that point.
 */
export function PlayBoard({ modeSwitch }: { modeSwitch?: ReactNode } = {}) {
  const [moves, setMoves] = useState<(FreeStep & { promotion?: PromotionPiece })[]>([])
  /** "Frei ziehen": rules off, any piece anywhere (freeMove.ts). */
  const [rulesOff, setRulesOff] = useState(false)
  /** Bumped to put the board back when a free move is refused. */
  const [resync, setResync] = useState(0)
  const [ply, setPly] = useState(0)
  const [orientation, setOrientation] = useState<Side>('white')
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square } | null>(
    null,
  )

  const { settings } = useSettings()

  const shown = useMemo(() => moves.slice(0, ply), [moves, ply])
  // After a rule-breaking move chess.js can no longer replay the moves; load the position instead.
  const anyFree = shown.some((step) => step.free)
  const chess = useMemo(
    () => (anyFree ? loose(shown[shown.length - 1].fen) : replay(shown)),
    [shown, anyFree],
  )
  const status = gameStatus(chess)
  const material = materialInfo(chess)
  const opening = useMemo(() => (anyFree ? null : detectOpening(shown)), [shown, anyFree])
  const turn = toSide(chess.turn())
  const last = shown.at(-1)
  const lastMove = useMemo<[Square, Square] | undefined>(
    () => (last ? [last.from, last.to] : undefined),
    [last],
  )
  const dests = useMemo(
    () => (status.kind === 'playing' && !pendingPromotion ? legalDests(chess) : new Map()),
    [chess, status.kind, pendingPromotion],
  )

  function push(step: (typeof moves)[number]) {
    const next = [...shown, step]
    setMoves(next)
    setPly(next.length)
  }

  function commit(from: Square, to: Square, promotion?: PromotionPiece) {
    const position = anyFree ? loose(chess.fen()) : replay(shown)
    try {
      const move = position.move({ from, to, promotion })
      push({ from, to, promotion, san: move.san, fen: position.fen(), free: false })
    } catch {
      // illegal: the board does not offer it
    }
  }

  function handleMove(from: Square, to: Square) {
    if (rulesOff) {
      const step = freeMove(chess.fen(), from, to)
      if (step) push(step)
      else setResync((n) => n + 1)
    } else if (needsPromotion(chess, from, to)) setPendingPromotion({ from, to })
    else commit(from, to)
  }

  function promote(piece: PromotionPiece) {
    if (!pendingPromotion) return
    commit(pendingPromotion.from, pendingPromotion.to, piece)
    setPendingPromotion(null)
  }

  function select(target: number) {
    setPendingPromotion(null)
    setPly(target)
  }

  function takeBack() {
    setPendingPromotion(null)
    const next = moves.slice(0, Math.max(0, ply - 1))
    setMoves(next)
    setPly(next.length)
  }

  function reset() {
    setPendingPromotion(null)
    setMoves([])
    setPly(0)
  }

  const bar = (side: Side) => (
    <PlayerBar
      name={sideName(side)}
      side={side}
      captured={material.captured[side]}
      lead={material.lead[side]}
      active={status.kind === 'playing' && turn === side}
    />
  )

  // Stockfish via the backend; a checkmate is already known from the rules. Positions no
  // engine can read (after free moves) are explained instead of sent.
  const problem = anyFree ? engineProblem(chess.fen()) : null
  const live = useEvaluation(settings.showEvalBar && !problem ? chess.fen() : null)
  const evalPoint: EvalPoint | null =
    status.kind === 'checkmate'
      ? { eval: { mate: 0 }, winPercent: status.winner === 'white' ? 100 : 0 }
      : live.point

  // Confetti once per mating position (stepping back and forth does not repeat it).
  const fen = chess.fen()
  const [celebratedFen, setCelebratedFen] = useState<string | null>(null)
  const endCelebration = useCallback(() => setCelebratedFen(fen), [fen])
  const celebrate = settings.winCelebration && status.kind === 'checkmate' && celebratedFen !== fen

  // Engine's best move for the chosen side, in the shown position (also for the side not to move).
  const [bestFor, setBestFor] = useState<Side | null>(null)
  const bestFen = bestFor ? fenWithSideToMove(fen, bestFor) : null
  const [best, setBest] = useState<{ fen: string; result: PositionEvaluation | string } | null>(
    null,
  )
  useEffect(() => {
    if (!bestFen) return
    let cancelled = false
    evaluatePosition(bestFen).then(
      (result) => !cancelled && setBest({ fen: bestFen, result }),
      (e: unknown) => !cancelled && setBest({ fen: bestFen, result: (e as Error).message }),
    )
    return () => {
      cancelled = true
    }
  }, [bestFen])
  const bestResult = best && best.fen === bestFen ? best.result : null
  const bestMove = typeof bestResult === 'object' ? bestResult?.bestMove : null
  const shapes = useMemo<DrawShape[]>(
    () =>
      bestMove
        ? [
            {
              orig: bestMove.uci.slice(0, 2) as Key,
              dest: bestMove.uci.slice(2, 4) as Key,
              brush: bestFor === 'white' ? 'green' : 'blue',
            },
          ]
        : [],
    [bestMove, bestFor],
  )
  let bestText = ''
  if (bestFor && !bestFen && problem) bestText = problem
  else if (bestFor && !bestFen)
    bestText =
      status.kind === 'playing'
        ? `${sideName(other(bestFor))} steht im Schach – erst muss ${sideName(other(bestFor))} ziehen.`
        : 'Die Partie ist vorbei.'
  else if (bestFor && !bestResult) bestText = 'Stockfish rechnet …'
  else if (typeof bestResult === 'string') bestText = bestResult
  else if (bestResult && bestMove)
    bestText = `${formatSan(bestMove.san, settings.notation)} (${formatEvalSigned(
      bestResult.eval,
      bestFor ?? 'white',
    )})`

  return (
    <section className="play">
      <div className={`play-board-column${settings.showEvalBar ? ' with-eval' : ''}`}>
        {bar(other(orientation))}
        <div className="board-row">
          {settings.showEvalBar && (
            <EvalBar
              point={evalPoint}
              turn={turn}
              orientation={orientation}
              emptyHint={problem ?? live.error ?? 'Bewertung lädt …'}
            />
          )}
          <div className="play-board">
            <ChessBoard
              // Remount while a promotion is open so the pawn snaps back until a piece is chosen.
              key={`${pendingPromotion ? 'promoting' : 'normal'}-${resync}`}
              fen={chess.fen()}
              orientation={orientation}
              turnColor={turn}
              dests={dests}
              free={rulesOff}
              lastMove={lastMove}
              inCheck={chess.inCheck()}
              onMove={handleMove}
              shapes={shapes}
            />
            {pendingPromotion && (
              <PromotionPicker
                square={pendingPromotion.to}
                color={turn}
                orientation={orientation}
                onPick={promote}
                onCancel={() => setPendingPromotion(null)}
              />
            )}
            {celebrate && status.kind === 'checkmate' && (
              <WinCelebration
                title="Schachmatt!"
                subtitle={`${sideName(status.winner)} gewinnt`}
                onDone={endCelebration}
              />
            )}
          </div>
        </div>
        {bar(orientation)}
      </div>

      <aside className="play-panel">
        <header className="panel-header">{modeSwitch ?? 'Freies Brett'}</header>

        {opening && (
          <p className="panel-opening">
            <span className="opening-label">
              <span className="opening-family">{opening.split(': ')[0]}</span>
              {opening.includes(': ') && (
                <span className="opening-variation">{opening.split(': ')[1]}</span>
              )}
            </span>
          </p>
        )}
        <p className={`status status-${status.kind}`}>{statusText(status)}</p>

        <div className="rules-switch" role="group" aria-label="Regeln">
          <button aria-pressed={!rulesOff} onClick={() => setRulesOff(false)}>
            Mit Regeln
          </button>
          <button aria-pressed={rulesOff} onClick={() => setRulesOff(true)}>
            Frei ziehen
          </button>
        </div>
        {rulesOff && (
          <p className="rules-hint">
            Jede Figur darf überall hin, danach ist die andere Farbe am Zug. Könige kann man nicht
            schlagen.
          </p>
        )}
        {problem && <p className="engine-problem">⚠ {problem}</p>}

        <div className="best-move-picker">
          <span className="best-move-label">Bester Zug für</span>
          {(['white', 'black'] as const).map((side) => (
            <button
              key={side}
              className={`best-move-side side-${side}${bestFor === side ? ' selected' : ''}`}
              aria-pressed={bestFor === side}
              onClick={() => setBestFor((current) => (current === side ? null : side))}
            >
              {sideName(side)}
            </button>
          ))}
        </div>
        {bestFor && <p className={`best-move-result best-${bestFor}`}>{bestText}</p>}

        <div className="panel-moves">
          {moves.length === 0 ? (
            <p className="hint">
              {rulesOff
                ? 'Zieh eine Figur – irgendwohin.'
                : 'Zieh eine Figur – nur legale Züge sind erlaubt.'}
            </p>
          ) : (
            <MoveList moves={moves} ply={ply} onSelect={select} />
          )}
        </div>

        <MoveNav
          ply={ply}
          last={moves.length}
          onSelect={select}
          onFlip={() => setOrientation(other)}
        />

        <div className="panel-actions">
          <button onClick={takeBack} disabled={ply === 0}>
            ↶ Zurücknehmen
          </button>
          <button onClick={reset} disabled={moves.length === 0}>
            Neue Partie
          </button>
        </div>
      </aside>
    </section>
  )
}
