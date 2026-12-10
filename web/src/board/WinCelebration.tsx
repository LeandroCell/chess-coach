import { useEffect, type CSSProperties } from 'react'
import './winCelebration.css'

/** How long the celebration stays before it fades out by itself. */
export const CELEBRATION_MS = 4200

const COLORS = ['var(--accent)', '#f4c542', '#ffffff', '#5d9948', '#e05a4f', '#4a7fc1']

/**
 * Confetti pieces with fixed, evenly spread values (no randomness during render):
 * multiplying the index by numbers without common factors scatters them nicely.
 */
const CONFETTI = Array.from({ length: 56 }, (_, i) => ({
  left: (i * 61) % 100,
  delay: ((i * 7) % 20) * 0.04,
  duration: 2.3 + ((i * 13) % 10) * 0.12,
  rotate: (i * 47) % 360,
  drift: ((i * 29) % 41) - 20,
  color: COLORS[i % COLORS.length],
  shape: (['rect', 'circle', 'strip'] as const)[i % 3],
}))

interface Props {
  title: string
  subtitle?: string
  /** Called when the celebration ends (timer or click). */
  onDone: () => void
}

/** Victory overlay above the board: confetti, a trophy and a banner. */
export function WinCelebration({ title, subtitle, onDone }: Props) {
  useEffect(() => {
    const timer = setTimeout(onDone, CELEBRATION_MS)
    return () => clearTimeout(timer)
  }, [onDone])

  return (
    <div className="win-celebration" role="status" onClick={onDone} title="Klicken zum Schließen">
      <div className="win-confetti" aria-hidden>
        {CONFETTI.map((piece, i) => (
          <span
            key={i}
            className={`confetti confetti-${piece.shape}`}
            style={
              {
                left: `${piece.left}%`,
                background: piece.color,
                animationDelay: `${piece.delay}s`,
                animationDuration: `${piece.duration}s`,
                '--rotate': `${piece.rotate}deg`,
                '--drift': `${piece.drift}cqi`,
              } as CSSProperties
            }
          />
        ))}
      </div>
      <div className="win-banner">
        <span className="win-trophy" aria-hidden>
          🏆
        </span>
        <strong className="win-title">{title}</strong>
        {subtitle && <span className="win-subtitle">{subtitle}</span>}
      </div>
    </div>
  )
}
