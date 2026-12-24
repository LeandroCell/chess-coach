import { describe, expect, it } from 'vitest'
import fixture from '../../../contracts/fixtures/move-explanation.json'
import type { MoveExplanation } from '../api/schema.gen.ts'
import { modelLabel, toResult } from './llmExplanation.ts'

const ok = fixture as MoveExplanation

describe('toResult', () => {
  it('keeps the model text', () => {
    const r = toResult(ok, 200, undefined)
    expect(r).toMatchObject({ kind: 'ok', provider: 'claude', model: 'claude-opus-5-5' })
    expect(r.kind === 'ok' && r.text.startsWith('Mit Nd4')).toBe(true)
  })
  it('503 means no model', () => {
    expect(toResult(undefined, 503, { detail: 'x' })).toEqual({
      kind: 'unavailable',
      reason: 'Kein Sprachmodell im Backend',
    })
  })
  it('an empty text is not an explanation', () => {
    expect(toResult({ ...ok, text: '  ' }, 200, undefined).kind).toBe('unavailable')
  })
})

describe('modelLabel', () => {
  it('names provider and model', () => {
    expect(modelLabel({ kind: 'ok', text: 'x', provider: 'claude', model: 'claude-haiku-5-5' })).toBe(
      'KI (Claude · claude-haiku-5-5)',
    )
  })
})
