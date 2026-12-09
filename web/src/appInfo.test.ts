import { describe, expect, it } from 'vitest'
import { appTitle } from './appInfo.ts'

// Smoke test: proves the vitest setup runs. Replace once real logic exists.
describe('appInfo', () => {
  it('has a title', () => {
    expect(appTitle).toBe('Chess Coach')
  })
})
