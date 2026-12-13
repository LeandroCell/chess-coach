import createClient from 'openapi-fetch'
import { describe, expect, it } from 'vitest'
import type { ImportJob, paths } from '../api/schema.gen.ts'
import { archiveMonth, importRecentGames } from './autoImport.ts'

const job = (over: Partial<ImportJob>): ImportJob => ({
  id: '7',
  username: 'me',
  status: 'running',
  archivesTotal: 1,
  archivesDone: 0,
  gamesImported: 0,
  error: null,
  startedAt: '2026-12-10T08:00:00Z',
  finishedAt: null,
  ...over,
})

/** Fake backend: POST answers with `start`, each GET with the next job in `polls`. */
async function run(start: ImportJob, polls: ImportJob[], all = false) {
  const requests: { method: string; path: string; body?: unknown }[] = []
  const fetch = async (request: Request) => {
    const isPost = request.method === 'POST'
    requests.push({
      method: request.method,
      path: new URL(request.url).pathname,
      body: isPost ? await request.json() : undefined,
    })
    return Response.json(isPost ? start : polls.shift(), { status: isPost ? 202 : 200 })
  }
  const client = createClient<paths>({ baseUrl: 'http://backend.test', fetch })
  const result = await importRecentGames(client, 'me', {
    now: new Date('2026-12-10T08:00:00Z'),
    pollMs: 0,
    all,
  })
  return { result, requests }
}

describe('archiveMonth', () => {
  it('formats the UTC month', () => {
    expect(archiveMonth(new Date('2026-12-10T08:00:00Z'))).toBe('2026-12')
    expect(archiveMonth(new Date('2027-01-01T00:30:00+02:00'))).toBe('2026-12')
  })
})

describe('importRecentGames', () => {
  it('imports the current month and waits for the job', async () => {
    const { result, requests } = await run(job({}), [
      job({ status: 'running' }),
      job({ status: 'done', gamesImported: 2 }),
    ])
    expect(result).toBe(2)
    expect(requests[0]).toEqual({
      method: 'POST',
      path: '/api/imports',
      body: { username: 'me', since: '2026-12' },
    })
    expect(requests.slice(1).map((r) => r.path)).toEqual(['/api/imports/7', '/api/imports/7'])
  })

  it('imports every month with all', async () => {
    const { result, requests } = await run(job({ status: 'done', gamesImported: 40 }), [], true)
    expect(result).toBe(40)
    expect(requests[0].body).toEqual({ username: 'me' })
  })

  it('returns 0 when nothing new arrived', async () => {
    expect((await run(job({ status: 'done' }), [])).result).toBe(0)
  })

  it('throws the backend error of a failed job', async () => {
    await expect(
      run(job({}), [job({ status: 'failed', error: 'Chess.com request failed (503)' })]),
    ).rejects.toThrow('Chess.com request failed (503)')
  })
})
