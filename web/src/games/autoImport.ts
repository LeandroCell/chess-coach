import { errorMessage, type ApiClient } from '../api/client.ts'
import type { ImportJob } from '../api/schema.gen.ts'

/**
 * Automatic import of finished Chess.com games.
 *
 * The backend only adds games it has not stored yet, and `since` limits the run to
 * the current month, so starting an import every few minutes is cheap. With `all`, every
 * month since the account started is fetched (for the first import, or when the current
 * month has no games yet); months already cached are not downloaded again. Only finished
 * games exist in the Chess.com archives; nothing here touches running games.
 */

/** Returning to the tab checks again, but not more often than this. */
export const AUTO_IMPORT_MIN_GAP_MS = 60_000

/** Chess.com archives are per UTC month: "YYYY-MM". */
export function archiveMonth(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
}

const isFinished = (job: ImportJob) => job.status === 'done' || job.status === 'failed'

/**
 * Starts an import for the current month (or, with `all`, for every month) and waits
 * until it is finished. Returns the number of new games; throws with the backend's
 * message on failure.
 */
export async function importRecentGames(
  client: ApiClient,
  username: string,
  options: { now?: Date; pollMs?: number; maxPolls?: number; all?: boolean } = {},
): Promise<number> {
  const { now = new Date(), pollMs = 1500, all = false } = options
  // A whole history takes one Chess.com request per month, one after another.
  const maxPolls = options.maxPolls ?? (all ? 800 : 80)
  const started = await client.POST('/api/imports', {
    body: all ? { username } : { username, since: archiveMonth(now) },
  })
  if (!started.data) throw new Error(errorMessage(started.error))

  let job = started.data
  for (let i = 0; !isFinished(job); i++) {
    if (i >= maxPolls) throw new Error('Import dauert zu lange')
    await new Promise((resolve) => setTimeout(resolve, pollMs))
    const polled = await client.GET('/api/imports/{importId}', {
      params: { path: { importId: job.id } },
    })
    if (!polled.data) throw new Error(errorMessage(polled.error))
    job = polled.data
  }
  if (job.status === 'failed') throw new Error(job.error ?? 'Import fehlgeschlagen')
  return job.gamesImported
}
