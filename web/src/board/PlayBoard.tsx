import type { Square } from 'chess.js'
import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { EvalBar } from '../analysis/EvalBar.tsx'
import type { EvalPoint } from '../analysis/evalBar.ts'
import { useEvaluation } from '../analysis/useEvaluation.ts'
import { useSettings } from '../settings/useSettings.ts'
import { ChessBoard } from './ChessBoard.tsx'
import {
  gameStatus,
  legalDests,
  materialInfo,
  needsPromotion,
  playMove,
  replay,
  toSide,
  type GameStatus,
  type PlayedMove,
  type PromotionPiece,
  type Side,
} from './game.ts'
import { MoveList, MoveNav } from './MoveList.tsx'
import { detectOpening } from './openings.ts'
import '../games/opening.css'
import { PlayerBar } from './PlayerBar.tsx'
import { WinCelebration } from './WinCelebration.tsx'
import './play.css'

const PROMOTION_CHOICES: { piece: PromotionPiece; label: string }[] = [
  { piece: 'q', label: '♕ Dame' },
  { piece: 'r', label: '♖ Turm' },
  { piece: 'b', label: '♗ Läufer' },
  { piece: 'n', label: '♘ Springer' },
]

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
  const [moves, setMoves] = useState<PlayedMove[]>([])
  const [ply, setPly] = useState(0)
  const [orientation, setOrientation] = useState<Side>('white')
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square } | null>(
    null,
  )

  const { settings } = useSettings()

  const shown = useMemo(() => moves.slice(0, ply), [moves, ply])
  const chess = useMemo(() => replay(shown), [shown])
  const status = gameStatus(chess)
  const material = materialInfo(chess)
  const opening = useMemo(() => detectOpening(shown), [shown])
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

  function commit(from: Square, to: Square, promotion?: PromotionPiece) {
    const next = playMove(shown, from, to, promotion)
    if (!next) return
    setMoves(next)
    setPly(next.length)
  }

  function handleMove(from: Square, to: Square) {
    if (needsPromotion(chess, from, to)) setPendingPromotion({ from, to })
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

  // Stockfish via the backend; a checkmate is already known from the rules.
  const live = useEvaluation(settings.showEvalBar ? chess.fen() : null)
  const evalPoint: EvalPoint | null =
    status.kind === 'checkmate'
      ? { eval: { mate: 0 }, winPercent: status.winner === 'white' ? 100 : 0 }
      : live.point

  // Confetti once per mating position (stepping back and forth does not repeat it).
  const fen = chess.fen()
  const [celebratedFen, setCelebratedFen] = useState<string | null>(null)
  const endCelebration = useCallback(() => setCelebratedFen(fen), [fen])
  const celebrate = settings.winCelebration && status.kind === 'checkmate' && celebratedFen !== fen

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
              emptyHint={live.error ?? 'Bewertung lädt …'}
            />
          )}
          <div className="play-board">
            <ChessBoard
              // Remount while a promotion is open so the pawn snaps back until a piece is chosen.
              key={pendingPromotion ? 'promoting' : 'normal'}
              fen={chess.fen()}
              orientation={orientation}
              turnColor={turn}
              dests={dests}
              lastMove={lastMove}
              inCheck={chess.inCheck()}
              onMove={handleMove}
            />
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

        {pendingPromotion && (
          <div className="promotion">
            <span>Umwandeln in:</span>
            {PROMOTION_CHOICES.map(({ piece, label }) => (
              <button key={piece} onClick={() => promote(piece)}>
                {label}
              </button>
            ))}
          </div>
        )}

        <div className="panel-moves">
          {moves.length === 0 ? (
            <p className="hint">Zieh eine Figur – nur legale Züge sind erlaubt.</p>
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
