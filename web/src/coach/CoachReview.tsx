import '../analysis/analysis.css'
import { MISTAKE_INFO } from '../analysis/classification.ts'
import { SpeakButton } from '../explain/SpeakButton.tsx'
import { VoiceStatus } from '../explain/VoiceStatus.tsx'
import { formatSan } from '../settings/settings.ts'
import { useSettings } from '../settings/useSettings.ts'
import { moveLabel, type ReviewItem } from './review.ts'

type Review =
  | { kind: 'loading'; done: number; total: number }
  | { kind: 'ready'; summary: string; items: ReviewItem[] }
  | { kind: 'failed'; message: string }

interface CoachReviewProps {
  review: Review
  viewing: ReviewItem | null
  onView: (item: ReviewItem) => void
}

/** Post-game talk: summary, then each mistake with explanation and rule of thumb. */
export function CoachReview({ review, viewing, onView }: CoachReviewProps) {
  const { settings } = useSettings()
  const fmt = (san: string) => formatSan(san, settings.notation)

  if (review.kind === 'loading') {
    return (
      <div className="coach-review">
        <div className="analysis-progress">
          <span className="spinner" aria-hidden />
          <span>Nachbesprechung wird vorbereitet …</span>
          {review.total > 0 && (
            <span className="analysis-progress-count">
              {review.done} / {review.total} Stellungen
            </span>
          )}
        </div>
      </div>
    )
  }
  if (review.kind === 'failed') {
    return (
      <div className="coach-review">
        <p className="coach-error">Nachbesprechung fehlgeschlagen: {review.message}</p>
      </div>
    )
  }

  return (
    <div className="coach-review" aria-live="polite">
      <div className="coach-line">
        <span className="coach-avatar" aria-hidden>
          ♞
        </span>
        <p className="coach-bubble">
          {review.summary}
          <SpeakButton text={review.summary} />
        </p>
      </div>
      <VoiceStatus />

      {review.items.map((item) => {
        const info = MISTAKE_INFO[item.kind]
        const spoken = `${item.lesson.title}. ${item.text ?? ''} Merksatz: ${item.lesson.rule}`
        return (
          <article
            key={item.ply}
            className={`review-item move-${item.kind}${viewing?.ply === item.ply ? ' current' : ''}`}
          >
            <header className="review-head">
              <button className="review-move" onClick={() => onView(item)} title="Stellung ansehen">
                {moveLabel(item.ply, fmt(item.played))}
                <span className="move-mark">{info.symbol}</span>
              </button>
              <span className="review-title">{item.lesson.title}</span>
              <SpeakButton text={spoken} />
            </header>
            <p className="review-better">
              Besser war <strong>{fmt(item.best)}</strong>
              <button className="review-show" onClick={() => onView(item)}>
                Auf dem Brett zeigen
              </button>
            </p>
            {item.text && <p className="review-text">{item.text}</p>}
            <p className="review-rule">
              <span aria-hidden>💡</span> <strong>Merksatz:</strong> {item.lesson.rule}
            </p>
          </article>
        )
      })}
    </div>
  )
}
