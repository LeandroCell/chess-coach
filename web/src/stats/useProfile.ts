import { useEffect, useState } from 'react'
import { api } from '../api/client.ts'
import type { PlayerProfile } from '../api/schema.gen.ts'

/** The backend's player profile for `username`; null while loading or if it fails. */
export function useProfile(username: string | null): PlayerProfile | null {
  const [profile, setProfile] = useState<PlayerProfile | null>(null)
  useEffect(() => {
    if (!username) return
    let cancelled = false
    api
      .GET('/api/profile', { params: { query: { username } } })
      .then(({ data }) => !cancelled && setProfile(data ?? null))
      .catch(() => !cancelled && setProfile(null))
    return () => {
      cancelled = true
    }
  }, [username])
  return profile
}
