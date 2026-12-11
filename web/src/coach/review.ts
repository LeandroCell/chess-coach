/**
 * Post-game review against the coach: the user's mistakes, each with a
 * thorough explanation from longer engine lines and the pattern to remember.
 * Built only after the game, so the coach gives nothing away while playing.
 */
import { Chess } from 'chess.js'
import type { Mistake } from '../analysis/classification.ts'
import type { Eval } from '../api/schema.gen.ts'
import type { Side } from '../board/game.ts'
import { engineLine } from '../explain/engineLine.ts'
import {
  explainMistake,
  lessonFor,
  recurringLessons,
  type ExplainInput,
  type Lesson,
} from '../explain/explain.ts'

/** A mistake noted during the game, with what the engine knew at that moment. */
export interface CoachMistake {
  /** 1-based ply of the user's move. */
  ply: number
  fenBefore: string
  played: string
  playedUci: string
  best: string
  bestUci: string
  /** Evaluation after the played move, White's view. */
  evalPlayed: Eval
  kind: Mistake
}

export interface ReviewItem extends CoachMistake {
  text: string | null
  lesson: Lesson
}

const SEVERITY: Record<Mistake, number> = { blunder: 3, mistake: 2, inaccuracy: 1 }

/** How deep the engine lines go for the review (plies after the move). */
const REVIEW_PLIES = 4

/** The worst `max` mistakes, in game order. */
export function pickForReview(list: readonly CoachMistake[], max = 6): CoachMistake[] {
  return [...list]
    .sort((a, b) => SEVERITY[b.kind] - SEVERITY[a.kind] || a.ply - b.ply)
    .slice(0, max)
    .sort((a, b) => a.ply - b.ply)
}

/** "12.Nf3" / "12…Nf6" from a ply. */
export function moveLabel(ply: number, san: string): string {
  const number = Math.ceil(ply / 2)
  return ply % 2 === 1 ? `${number}.${san}` : `${number}…${san}`
}

/** Explains every picked mistake with fresh, longer engine lines. */
export async function buildReview(
  mistakes: readonly CoachMistake[],
  mover: Side,
  format: (san: string) => string,
  onProgress: (done: number, total: number) => void,
): Promise<ReviewItem[]> {
  const picked = pickForReview(mistakes)
  let done = 0
  onProgress(0, picked.length)
  // All mistakes at once: one engine request per line instead of one per ply.
  return Promise.all(
    picked.map(async (m) => {
      const afterPlayed = new Chess(m.fenBefore)
      afterPlayed.move(m.played)
      const afterBest = new Chess(m.fenBefore)
      afterBest.move(m.best)
      const [playedLine, bestLine] = await Promise.all([
        engineLine(afterPlayed.fen(), REVIEW_PLIES),
        engineLine(afterBest.fen(), REVIEW_PLIES),
      ])
      const input: ExplainInput = {
        fenBefore: m.fenBefore,
        mover,
        played: m.played,
        playedLine: playedLine.san,
        best: m.best,
        bestLine: bestLine.san,
        evalPlayed: m.evalPlayed,
        evalBest: bestLine.eval,
        format,
      }
      onProgress(++done, picked.length)
      return { ...m, text: explainMistake(input), lesson: lessonFor(input) }
    }),
  )
}

/** Opening words of the review: counts, the main pattern and its rule. */
/** What the review card of one mistake says, as one text for the voice. */
export function reviewSpeech(item: ReviewItem): string {
  return [`${item.lesson.title}.`, item.text, `Merksatz: ${item.lesson.rule}`]
    .filter(Boolean)
    .join(' ')
}

export function reviewSummary(all: readonly CoachMistake[], items: readonly ReviewItem[]): string {
  if (all.length === 0)
    return 'Nachbesprechung: kein einziger Fehler. Ich bin ehrlich beeindruckt, und ein bisschen misstrauisch.'
  const count = (k: Mistake) => all.filter((m) => m.kind === k).length
  const parts = [
    [count('blunder'), 'Blunder', 'Blunder'],
    [count('mistake'), 'Fehler', 'Fehler'],
    [count('inaccuracy'), 'Ungenauigkeit', 'Ungenauigkeiten'],
  ]
    .filter(([n]) => (n as number) > 0)
    .map(([n, one, many]) => `${n} ${n === 1 ? one : many}`)
  const main = recurringLessons(items.map((i) => i.lesson))[0]
  const theme = main
    ? ` Dein Hauptthema heute: ${main.lesson.title}, ${main.count}-mal. Merk dir: ${main.lesson.rule}`
    : ''
  return `Nachbesprechung: ${parts.join(', ')}. Hier sind die wichtigsten Stellen.${theme}`
}
