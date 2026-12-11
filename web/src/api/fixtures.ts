import type { paths } from './schema.gen.ts'

type HttpMethod = 'get' | 'put' | 'post' | 'delete' | 'patch'

/**
 * Every (path, method, status) combination the contract defines.
 * Derived from the generated types, so a typo or a removed endpoint fails `tsc`.
 */
export type ApiResponseRef = {
  [P in keyof paths]: {
    [M in HttpMethod]-?: NonNullable<paths[P][M]> extends { responses: infer R }
      ? { path: P; method: M; status: keyof R & number }
      : never
  }[HttpMethod]
}[keyof paths]

/**
 * Which contract response each file in `contracts/fixtures/` is an example of.
 * Mirrors the table in `contracts/README.md`. The contract test checks every
 * fixture against these responses and fails on fixtures missing from this map.
 */
export const fixtureResponses = {
  'games-list.json': [{ path: '/api/games', method: 'get', status: 200 }],
  'game-0001-detail.json': [{ path: '/api/games/{gameId}', method: 'get', status: 200 }],
  'evaluate-startpos.json': [{ path: '/api/evaluate', method: 'post', status: 200 }],
  'game-0001-analysis.json': [{ path: '/api/games/{gameId}/analysis', method: 'get', status: 200 }],
  'analysis-status-running.json': [
    { path: '/api/games/{gameId}/analysis/status', method: 'get', status: 200 },
    { path: '/api/games/{gameId}/analysis', method: 'post', status: 202 },
  ],
  'import-job-running.json': [
    { path: '/api/imports', method: 'post', status: 202 },
    { path: '/api/imports/{importId}', method: 'get', status: 200 },
  ],
  'puzzle-next.json': [{ path: '/api/puzzles/next', method: 'get', status: 200 }],
  'puzzle-attempt-continue.json': [
    { path: '/api/puzzles/{puzzleId}/attempt', method: 'post', status: 200 },
  ],
  'puzzle-attempt-failed.json': [
    { path: '/api/puzzles/{puzzleId}/attempt', method: 'post', status: 200 },
  ],
  'puzzle-attempt-solved.json': [
    { path: '/api/puzzles/{puzzleId}/attempt', method: 'post', status: 200 },
  ],
  'puzzle-rating.json': [{ path: '/api/puzzles/rating', method: 'get', status: 200 }],
  'puzzle-history.json': [{ path: '/api/puzzles/history', method: 'get', status: 200 }],
  'profile.json': [{ path: '/api/profile', method: 'get', status: 200 }],
  'bot-move.json': [{ path: '/api/bot/move', method: 'post', status: 200 }],
  'bot-engines.json': [{ path: '/api/bot/engines', method: 'get', status: 200 }],
  'daily.json': [{ path: '/api/daily', method: 'get', status: 200 }],
  'move-explanation.json': [
    { path: '/api/games/{gameId}/moves/{ply}/explanation', method: 'post', status: 200 },
  ],
} as const satisfies Record<string, readonly ApiResponseRef[]>
