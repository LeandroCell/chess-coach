import type { PieceSymbol, Side } from './game.ts'

// Text-style glyphs (U+FE0E) so Windows does not render them as emoji.
const GLYPHS: Record<PieceSymbol, string> = {
  p: '♟︎',
  n: '♞︎',
  b: '♝︎',
  r: '♜︎',
  q: '♛︎',
  k: '♚︎',
}

interface PlayerBarProps {
  name: string
  rating?: number | null
  /** Color this player plays. */
  side: Side
  /** Opponent pieces this player has captured. */
  captured: readonly PieceSymbol[]
  /** Material lead in pawns; shown as "+N" when > 0. */
  lead: number
  /** Highlights the bar of the side to move. */
  active: boolean
  /** Remaining time, already formatted ("4:58"); omitted = no clock. */
  clock?: string
}

/** Name, rating, captured pieces and clock above or below the board. */
export function PlayerBar({ name, rating, side, captured, lead, active, clock }: PlayerBarProps) {
  const capturedSide = side === 'white' ? 'black' : 'white'
  return (
    <div className={`player-bar${active ? ' player-bar-active' : ''}`}>
      <span className={`player-avatar player-avatar-${side}`} aria-hidden>
        {GLYPHS.k}
      </span>
      <div className="player-info">
        <div>
          <span className="player-name">{name}</span>
          {rating != null && <span className="player-rating">({rating})</span>}
        </div>
        <div className="player-captured" aria-label="geschlagene Figuren">
          {captured.map((piece, i) => (
            <span key={i} className={`captured-piece captured-${capturedSide}`}>
              {GLYPHS[piece]}
            </span>
          ))}
          {lead > 0 && <span className="player-lead">+{lead}</span>}
        </div>
      </div>
      {clock && <span className={`player-clock player-clock-${side}`}>{clock}</span>}
    </div>
  )
}
