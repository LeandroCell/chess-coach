import type { Square } from 'chess.js'
import { createElement, useEffect } from 'react'
import type { PromotionPiece, Side } from './game.ts'
import { CHOICES, pickerLayout } from './promotion.ts'
import './promotion.css'

interface Props {
  /** Promotion square. */
  square: Square
  color: Side
  orientation: Side
  onPick: (piece: PromotionPiece) => void
  onCancel: () => void
}

/**
 * Promotion choice on the board itself: the pieces pop up on the promotion
 * square, queen first. Click outside or Escape cancels; D/S/T/L pick by key.
 */
export function PromotionPicker({ square, color, orientation, onPick, onCancel }: Props) {
  const { column, rows } = pickerLayout(square, orientation)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return onCancel()
      const choice = CHOICES.find((c) => c.key === e.key.toLowerCase() || c.piece === e.key)
      if (choice) onPick(choice.piece)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onPick, onCancel])

  return (
    <div
      className="promo-overlay"
      role="dialog"
      aria-label="Umwandeln in"
      onClick={onCancel}
      onContextMenu={(e) => {
        e.preventDefault()
        onCancel()
      }}
    >
      <div className="promo-column" style={{ left: `${column * 12.5}%` }} aria-hidden />
      {CHOICES.map((c, i) => (
        <button
          key={c.piece}
          className={`promo-choice cg-wrap${column >= 6 ? ' promo-flip' : ''}`}
          style={
            {
              left: `${column * 12.5}%`,
              top: `${rows[i] * 12.5}%`,
              '--i': i,
            } as React.CSSProperties
          }
          title={`${c.name} (${c.key.toUpperCase()})`}
          aria-label={c.name}
          autoFocus={i === 0}
          onClick={(e) => {
            e.stopPropagation()
            onPick(c.piece)
          }}
        >
          <span className="promo-glow" aria-hidden />
          {/* chessground's piece images hang on <piece class="white queen">. */}
          {createElement('piece', { className: `${color} ${c.role}` })}
          <span className="promo-name">{c.name}</span>
        </button>
      ))}
    </div>
  )
}
