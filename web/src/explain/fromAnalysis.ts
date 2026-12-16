import { Chess, type PieceSymbol } from 'chess.js'
import type { GameAnalysis } from '../api/schema.gen.ts'
import { mistakeAt } from '../analysis/classification.ts'
import {
  explainGoodMove,
  explainMistake,
  lessonFor,
  type ExplainInput,
  type GoodQuality,
  type Lesson,
} from './explain.ts'

interface Options {
  format?: (san: string) => string
  own?: boolean
}

/**
 * Facts for the move at `ply` of a finished analysis, or null if it was no mistake.
 * The engine lines stored with each move are from the position before it: this
 * move's lines give the best move and its continuation, the next move's lines the
 * refutation of what was played.
 */
function inputAt(analysis: GameAnalysis, ply: number, options: Options): ExplainInput | null {
  if (!mistakeAt(analysis, ply)) return null
  const move = analysis.moves[ply - 1]
  const best = move?.lines[0]
  if (!move || !best || best.pvSan.length === 0) return null
  const fenBefore = ply === 1 ? analysis.initialFen : analysis.moves[ply - 2].fenAfter
  return {
    fenBefore,
    mover: move.color,
    played: move.san,
    playedLine: analysis.moves[ply]?.lines[0]?.pvSan ?? [],
    best: best.pvSan[0],
    bestLine: best.pvSan.slice(1),
    evalPlayed: move.eval,
    evalBest: best.eval,
    motifs: move.missedMotifs,
    ...options,
  }
}

/** The piece the move at `ply` took, if any. */
function capturedBy(analysis: GameAnalysis, ply: number): PieceSymbol | undefined {
  const move = analysis.moves[ply - 1]
  if (!move?.san.includes('x')) return undefined
  const fen = ply === 1 ? analysis.initialFen : analysis.moves[ply - 2].fenAfter
  try {
    return new Chess(fen).move(move.san).captured
  } catch {
    return undefined
  }
}

/** What a move that was no mistake does; null if there is nothing to say. */
function explainGood(analysis: GameAnalysis, ply: number, options: Options): string | null {
  const move = analysis.moves[ply - 1]
  const best = move?.lines[0]
  if (!move || !best || best.pvSan.length === 0) return null
  const previous = analysis.moves[ply - 2]
  return explainGoodMove({
    fenBefore: ply === 1 ? analysis.initialFen : previous.fenAfter,
    mover: move.color,
    played: move.san,
    quality: move.quality as GoodQuality,
    playedLine: analysis.moves[ply]?.lines[0]?.pvSan ?? [],
    best: best.pvSan[0],
    bestLine: best.pvSan.slice(1),
    evalBefore: previous?.eval ?? analysis.initialEval,
    evalPlayed: move.eval,
    evalBest: best.eval,
    evalSecond: move.lines[1]?.eval,
    previous: previous?.san,
    previousCaptured: previous && capturedBy(analysis, ply - 1),
    format: options.format,
  })
}

/** Explanation for the move at `ply`: why it was a mistake, or else what it does. */
export function explainAnalysedMove(
  analysis: GameAnalysis,
  ply: number,
  options: Options = {},
): string | null {
  const input = inputAt(analysis, ply, options)
  if (input) return explainMistake(input)
  if (mistakeAt(analysis, ply)) return null
  return explainGood(analysis, ply, options)
}

/** The pattern behind the mistake at `ply` and its rule of thumb. */
export function lessonForAnalysedMove(analysis: GameAnalysis, ply: number): Lesson | null {
  const input = inputAt(analysis, ply, {})
  return input && lessonFor(input)
}
