import { Chess } from 'chess.js'
import { useEffect, useState } from 'react'
import { evaluatePosition } from '../analysis/evaluate.ts'

/** Ten moves per side, enough opening theory for club level. */
export const THEORY_PLIES = 20

export interface LinePly {
  san: string
  /** From the opening book (hand-written theory); false = Stockfish's continuation. */
  book: boolean
}

/**
 * The book line, continued with Stockfish's main line (`pv` of POST /api/evaluate)
 * up to THEORY_PLIES. Without an engine it stays the book line.
 */
export function useTheoryLine(book: readonly string[]): LinePly[] {
  const key = book.join(' ')
  const [extra, setExtra] = useState<{ key: string; sans: string[] }>({ key: '', sans: [] })

  useEffect(() => {
    let cancelled = false
    async function extend() {
      const chess = new Chess()
      for (const san of key.split(' ').filter(Boolean)) chess.move(san)
      const sans: string[] = []
      while (chess.history().length < THEORY_PLIES && !chess.isGameOver()) {
        const { pv } = await evaluatePosition(chess.fen())
        if (cancelled || pv.length === 0) break
        for (const m of pv) {
          if (chess.history().length >= THEORY_PLIES) break
          sans.push(chess.move(m.san).san)
        }
        setExtra({ key, sans: [...sans] })
      }
    }
    extend().catch(() => {
      // no engine (fixture mode, backend down): the book line alone
    })
    return () => {
      cancelled = true
    }
  }, [key])

  return [
    ...book.map((san) => ({ san, book: true })),
    ...(extra.key === key ? extra.sans : []).map((san) => ({ san, book: false })),
  ]
}
