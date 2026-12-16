import { useMe } from '../games/useMe.ts'
import { useProfile } from '../stats/useProfile.ts'

/** Your current Chess.com rating (last point of the profile's rating history), or null. */
export function useMyRating(): number | null {
  const me = useMe()
  const profile = useProfile(me.ready ? me.name : null)
  return profile?.ratingHistory.at(-1)?.rating ?? null
}
