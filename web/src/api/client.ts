import createClient from 'openapi-fetch'
import { fixtureFetch } from './fixtureFetch.ts'
import type { paths } from './schema.gen.ts'

/**
 * Where data comes from:
 * - 'fixtures': example responses from contracts/fixtures/ (default, works without backend)
 * - 'api': the real backend (in dev, Vite proxies /api to http://127.0.0.1:8000)
 *
 * Switch with VITE_API_MODE in web/.env.local (see .env.example).
 */
export type ApiMode = 'fixtures' | 'api'

export function apiModeFromEnv(value: string | undefined): ApiMode {
  return value === 'api' ? 'api' : 'fixtures'
}

export function createApiClient(mode: ApiMode, baseUrl = '') {
  return mode === 'api'
    ? createClient<paths>({ baseUrl })
    : // The base URL is never contacted: fixtureFetch answers every request locally.
      createClient<paths>({ baseUrl: 'http://fixtures.invalid', fetch: fixtureFetch })
}

export type ApiClient = ReturnType<typeof createApiClient>

/**
 * Human-readable text for an API error body. `detail` is a string for most
 * errors, but a list of field errors for 422 validation errors.
 */
export function errorMessage(error: { detail?: string | { msg: string }[] } | undefined): string {
  const detail = error?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail) && detail.length > 0) return detail.map((d) => d.msg).join('; ')
  return 'unbekannter Fehler'
}

export const apiMode = apiModeFromEnv(import.meta.env.VITE_API_MODE)
export const api = createApiClient(apiMode, import.meta.env.VITE_API_BASE_URL ?? '')
