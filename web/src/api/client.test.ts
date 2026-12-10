import { describe, expect, it } from 'vitest'
import { apiModeFromEnv, createApiClient, errorMessage } from './client.ts'

describe('errorMessage', () => {
  it('reads plain and validation (422) error bodies', () => {
    expect(errorMessage({ detail: 'Game not found' })).toBe('Game not found')
    expect(
      errorMessage({ detail: [{ msg: 'Field required' }, { msg: 'Input should be > 0' }] }),
    ).toBe('Field required; Input should be > 0')
    expect(errorMessage(undefined)).toBe('unbekannter Fehler')
  })
})

describe('api mode switch', () => {
  it('defaults to fixtures and only switches on "api"', () => {
    expect(apiModeFromEnv(undefined)).toBe('fixtures')
    expect(apiModeFromEnv('')).toBe('fixtures')
    expect(apiModeFromEnv('typo')).toBe('fixtures')
    expect(apiModeFromEnv('api')).toBe('api')
  })
})

describe('fixture client', () => {
  const api = createApiClient('fixtures')

  it('lists games from games-list.json', async () => {
    const { data, error } = await api.GET('/api/games', { params: { query: { limit: 20 } } })
    expect(error).toBeUndefined()
    expect(data?.items.length).toBeGreaterThan(0)
    expect(data?.total).toBe(data?.items.length)
  })

  it('returns the example game for any game id', async () => {
    const { data } = await api.GET('/api/games/{gameId}', {
      params: { path: { gameId: 'whatever' } },
    })
    expect(data?.moves.length).toBe(data?.plyCount)
  })

  it('answers POSTs with the fixture status code', async () => {
    const { data, response } = await api.POST('/api/imports', {
      body: { username: 'someone' },
    })
    expect(response.status).toBe(202)
    expect(data?.status).toBe('running')
  })

  it('returns a contract-shaped 404 for endpoints without a fixture', async () => {
    const { data, error, response } = await api.GET('/api/health')
    expect(data).toBeUndefined()
    expect(response.status).toBe(404)
    expect(error).toMatchObject({ detail: expect.stringContaining('/api/health') })
  })
})
