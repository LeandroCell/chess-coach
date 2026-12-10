import type { Square } from 'chess.js'
import { useMemo, useState } from 'react'
import { ChessBoard } from './ChessBoard.tsx'
import {
  gameStatus,
  legalDests,
  moveRows,
  needsPromotion,
  playMove,
  replay,
  toSide,
  type GameStatus,
  type PlayedMove,
  type PromotionPiece,
  type Side,
} from './game.ts'

const PROMOTION_CHOICES: { piece: PromotionPiece; label: string }[] = [
  { piece: 'q', label: '♕ Dame' },
  { piece: 'r', label: '♖ Turm' },
  { piece: 'b', label: '♗ Läufer' },
  { piece: 'n', label: '♘ Springer' },
]

const sideName = (side: Side) => (side === 'white' ? 'Weiß' : 'Schwarz')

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

/** Free play on our own board: both sides are moved by hand, chess.js checks legality. */
export function PlayBoard() {
  const [moves, setMoves] = useState<PlayedMove[]>([])
  const [orientation, setOrientation] = useState<Side>('white')
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square } | null>(
    null,
  )

  const chess = useMemo(() => replay(moves), [moves])
  const status = gameStatus(chess)
  const last = moves.at(-1)
  const lastMove = useMemo<[Square, Square] | undefined>(
    () => (last ? [last.from, last.to] : undefined),
    [last],
  )
  const dests = useMemo(
    () => (status.kind === 'playing' && !pendingPromotion ? legalDests(chess) : new Map()),
    [chess, status.kind, pendingPromotion],
  )

  function handleMove(from: Square, to: Square) {
    if (needsPromotion(chess, from, to)) {
      setPendingPromotion({ from, to })
      return
    }
    setMoves((current) => playMove(current, from, to) ?? current)
  }

  function promote(piece: PromotionPiece) {
    if (!pendingPromotion) return
    const { from, to } = pendingPromotion
    setMoves((current) => playMove(current, from, to, piece) ?? current)
    setPendingPromotion(null)
  }

  function undo() {
    setPendingPromotion(null)
    setMoves((current) => current.slice(0, -1))
  }

  return (
    <section className="play">
      <div className="play-board">
        <ChessBoard
          // Remount while a promotion is open so the pawn snaps back until a piece is chosen.
          key={pendingPromotion ? 'promoting' : 'normal'}
          fen={chess.fen()}
          orientation={orientation}
          turnColor={toSide(chess.turn())}
          dests={dests}
          lastMove={lastMove}
          inCheck={chess.inCheck()}
          onMove={handleMove}
        />
      </div>

      <aside className="play-panel">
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

        <div className="controls">
          <button onClick={undo} disabled={moves.length === 0}>
            ↶ Zurück
          </button>
          <button
            onClick={() => {
              setMoves([])
              setPendingPromotion(null)
            }}
            disabled={moves.length === 0}
          >
            Neue Partie
          </button>
          <button onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}>
            ⇅ Brett drehen
          </button>
        </div>

        <ol className="move-list">
          {moveRows(moves).map(([number, white, black]) => (
            <li key={number}>
              <span className="move-number">{number}.</span>
              <span>{white}</span>
              <span>{black ?? ''}</span>
            </li>
          ))}
        </ol>
        {moves.length === 0 && (
          <p className="hint">Zieh eine Figur – nur legale Züge sind erlaubt.</p>
        )}
      </aside>
    </section>
  )
}
