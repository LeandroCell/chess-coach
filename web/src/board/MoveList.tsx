import { useEffect, useRef } from 'react'
import { formatSan } from '../settings/settings.ts'
import { useSettings } from '../settings/useSettings.ts'
import { moveRows } from './game.ts'

interface MoveListProps {
  moves: readonly { san: string }[]
  /** Position shown on the board: 0 = start, n = after the n-th move. */
  ply: number
  onSelect: (ply: number) => void
  /** Small extra text after a move, e.g. the time spent on it. */
  note?: (ply: number) => string | undefined
}

/** Numbered two-column move list; the shown move is highlighted and every move is clickable. */
export function MoveList({ moves, ply, onSelect, note }: MoveListProps) {
  const listRef = useRef<HTMLOListElement>(null)
  const { settings } = useSettings()

  // Keep the highlighted move in view while stepping through a long game.
  useEffect(() => {
    listRef.current
      ?.querySelector('.move-current')
      ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [ply])

  return (
    <ol className="move-list" ref={listRef}>
      {moveRows(moves).map(({ number, white, black }) => (
        <li key={number} className={number % 2 === 0 ? 'move-row-even' : undefined}>
          <span className="move-number">{number}.</span>
          {[white, black].map((cell, i) =>
            cell ? (
              <span key={i} className="move-cell">
                <button
                  className={`move${cell.ply === ply ? ' move-current' : ''}`}
                  onClick={() => onSelect(cell.ply)}
                >
                  {formatSan(cell.san, settings.notation)}
                </button>
                {note?.(cell.ply) && <span className="move-note">{note(cell.ply)}</span>}
              </span>
            ) : (
              <span key={i} />
            ),
          )}
        </li>
      ))}
    </ol>
  )
}

interface MoveNavProps {
  ply: number
  last: number
  onSelect: (ply: number) => void
  onFlip: () => void
}

/** ⏮ ◀ ▶ ⏭ plus board flip. Arrow keys work too (←/→ one move, ↑/↓ or Home/End to the ends). */
export function MoveNav({ ply, last, onSelect, onFlip }: MoveNavProps) {
  const go = (target: number) => onSelect(Math.max(0, Math.min(last, target)))

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement)
        return
      const target = {
        ArrowLeft: ply - 1,
        ArrowRight: ply + 1,
        ArrowUp: 0,
        Home: 0,
        ArrowDown: last,
        End: last,
      }[event.key]
      if (target === undefined) return
      event.preventDefault()
      onSelect(Math.max(0, Math.min(last, target)))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ply, last, onSelect])

  return (
    <div className="move-nav">
      <button onClick={onFlip} title="Brett drehen" aria-label="Brett drehen">
        ⇅
      </button>
      <button onClick={() => go(0)} disabled={ply === 0} title="Anfang" aria-label="Anfang">
        ⏮
      </button>
      <button
        onClick={() => go(ply - 1)}
        disabled={ply === 0}
        title="Zug zurück (←)"
        aria-label="Zug zurück"
      >
        ◀
      </button>
      <button
        onClick={() => go(ply + 1)}
        disabled={ply === last}
        title="Zug vor (→)"
        aria-label="Zug vor"
      >
        ▶
      </button>
      <button onClick={() => go(last)} disabled={ply === last} title="Ende" aria-label="Ende">
        ⏭
      </button>
    </div>
  )
}
