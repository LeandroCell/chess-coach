import { fixtureResponses } from './fixtures.ts'

// Fixture JSON is loaded lazily, so it only ends up in the browser in fixture mode.
const fixtureLoaders = import.meta.glob<unknown>('../../../contracts/fixtures/*.json', {
  import: 'default',
})

const loaderFor = (file: string) =>
  Object.entries(fixtureLoaders).find(([path]) => path.endsWith(`/${file}`))?.[1]

/** '/api/games/{gameId}' -> /^\/api\/games\/[^/]+$/ */
const templateToRegExp = (template: string) =>
  new RegExp(`^${template.replace(/\{[^/}]+\}/g, '[^/]+')}$`)

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

/**
 * A `fetch` replacement that answers API requests with the example responses
 * from `contracts/fixtures/`, using the mapping in `fixtures.ts`.
 * Path parameters and query strings are ignored: every game id returns the example game.
 */
export async function fixtureFetch(request: Request): Promise<Response> {
  const { pathname } = new URL(request.url)
  const method = request.method.toLowerCase()

  for (const [file, refs] of Object.entries(fixtureResponses)) {
    const ref = refs.find((r) => r.method === method && templateToRegExp(r.path).test(pathname))
    const load = ref && loaderFor(file)
    if (ref && load) return json(await load(), ref.status)
  }
  return json({ detail: `No fixture for ${request.method} ${pathname}` }, 404)
}
