import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PositionEvaluation } from '../api/schema.gen.ts'

const evaluatePosition = vi.fn<(fen: string) => Promise<PositionEvaluation>>()
vi.mock('../analysis/evaluate.ts', () => ({ evaluatePosition }))
const { engineLine } = await import('./engineLine.ts')

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const ref = (uci: string, san: string) => ({ uci, san })
const evaluation = (pv: { uci: string; san: string }[]): PositionEvaluation => ({
  fen: START,
  eval: { cp: 20 },
  winPercent: 52,
  bestMove: pv[0] ?? null,
  pv,
  lines: [],
  depth: 12,
})

describe('engineLine', () => {
  beforeEach(() => evaluatePosition.mockReset())

  it('takes the main line from one request', async () => {
    evaluatePosition.mockResolvedValue(
      evaluation([ref('e2e4', 'e4'), ref('e7e5', 'e5'), ref('g1f3', 'Nf3'), ref('b8c6', 'Nc6')]),
    )
    expect(await engineLine(START, 3)).toEqual({ eval: { cp: 20 }, san: ['e4', 'e5', 'Nf3'] })
    expect(evaluatePosition).toHaveBeenCalledTimes(1)
  })

  it('stops at an illegal move', async () => {
    evaluatePosition.mockResolvedValue(evaluation([ref('e2e4', 'e4'), ref('e2e4', 'e4')]))
    expect((await engineLine(START, 4)).san).toEqual(['e4'])
  })

  it('falls back to one request per ply without a main line', async () => {
    evaluatePosition
      .mockResolvedValueOnce({ ...evaluation([]), bestMove: ref('e2e4', 'e4') })
      .mockResolvedValueOnce({ ...evaluation([]), bestMove: ref('e7e5', 'e5') })
    expect((await engineLine(START, 2)).san).toEqual(['e4', 'e5'])
    expect(evaluatePosition).toHaveBeenCalledTimes(2)
  })
})
