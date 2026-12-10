import type { Side } from '../board/game.ts'
import { evalLeader, formatEval, formatEvalSigned, whiteShare, type EvalPoint } from './evalBar.ts'
import './evalBar.css'

interface Props {
  /** null = no analysis yet: neutral bar without a number. */
  point: EvalPoint | null
  /** Side to move in the shown position (needed to read "mate 0"). */
  turn: Side
  /** Board orientation: White's part grows from the bottom edge of the own side. */
  orientation: Side
  /** Tooltip while there is no evaluation. */
  emptyHint?: string
}

/** Vertical bar like on chess.com: White's share of the bar = White's winning chances. */
export function EvalBar({
  point,
  turn,
  orientation,
  emptyHint = 'Noch keine Stockfish-Analyse für diese Partie',
}: Props) {
  const share = point ? whiteShare(point, turn) : 50
  const leader = point ? evalLeader(point.eval, turn) : null
  // The number sits at the end of the leading side, inside its color.
  const labelAtBottom = leader === orientation

  return (
    <div
      className={`eval-bar eval-bar-${orientation}${point ? '' : ' eval-bar-empty'}`}
      title={point ? `Stockfish: ${formatEvalSigned(point.eval, turn)}` : emptyHint}
      role="meter"
      aria-label="Bewertung"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(share)}
    >
      <div className="eval-fill" style={{ height: `${share}%` }} />
      {point && leader && (
        <span
          className={`eval-label eval-label-${leader} ${labelAtBottom ? 'eval-label-bottom' : 'eval-label-top'}`}
        >
          {formatEval(point.eval, turn)}
        </span>
      )}
    </div>
  )
}
