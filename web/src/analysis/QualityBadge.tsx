import { QUALITY_INFO, type Quality } from './moveQuality.ts'

/** Round coloured badge with the rating symbol (own design, Chess.com-like meaning). */
export function QualityBadge({ quality, large = false }: { quality: Quality; large?: boolean }) {
  return (
    <span
      className={`q-badge q-${quality}${large ? ' q-large' : ''}`}
      title={QUALITY_INFO[quality].label}
      aria-label={QUALITY_INFO[quality].label}
    >
      {QUALITY_INFO[quality].symbol}
    </span>
  )
}
