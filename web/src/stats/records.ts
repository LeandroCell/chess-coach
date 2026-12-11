import type { PlayerProfile } from '../api/schema.gen.ts'
import { chronological, longestStreak, type MyGame } from './achievements.ts'

export interface Overview {
  games: number
  wins: number
  draws: number
  losses: number
  /** Percent of games won, null without games. */
  winRate: number | null
  /** Current run: positive = wins in a row, negative = losses in a row. */
  streak: number
  bestStreak: number
  rating: number | null
  peakRating: number | null
  /** Own rating per game, oldest first (games without rating skipped). */
  ratingHistory: number[]
}

export function overview(games: readonly MyGame[]): Overview {
  const ordered = chronological(games)
  const count = (o: string) => games.filter((g) => g.side.outcome === o).length
  let streak = 0
  for (const { side } of [...ordered].reverse()) {
    if (side.outcome === 'win' && streak >= 0) streak++
    else if (side.outcome === 'loss' && streak <= 0) streak--
    else break
  }
  const ratingHistory = ordered
    .map(({ side }) => side.me.rating)
    .filter((r): r is number => r != null)
  return {
    games: games.length,
    wins: count('win'),
    draws: count('draw'),
    losses: count('loss'),
    winRate: games.length ? Math.round((count('win') / games.length) * 100) : null,
    streak,
    bestStreak: longestStreak(games),
    rating: ratingHistory.at(-1) ?? null,
    peakRating: ratingHistory.length ? Math.max(...ratingHistory) : null,
    ratingHistory,
  }
}

export interface Record {
  id: string
  icon: string
  label: string
  value: string
  detail: string
}

const date = (iso: string) => new Date(iso).toLocaleDateString('de-DE')

/** Personal bests from the game list and, if present, the profile. */
export function records(games: readonly MyGame[], profile: PlayerProfile | null): Record[] {
  const out: Record[] = []
  const won = games.filter((g) => g.side.outcome === 'win')

  const upset = won
    .filter((g) => g.side.opponent.rating != null && g.side.me.rating != null)
    .map((g) => ({ g, diff: g.side.opponent.rating! - g.side.me.rating! }))
    .sort((a, b) => b.diff - a.diff)[0]
  if (upset && upset.diff > 0)
    out.push({
      id: 'upset',
      icon: '🗡️',
      label: 'Größter Coup',
      value: `+${upset.diff}`,
      detail: `gegen ${upset.g.side.opponent.username} (${upset.g.side.opponent.rating}), ${date(upset.g.game.playedAt)}`,
    })

  const fastest = [...won].sort((a, b) => a.game.plyCount - b.game.plyCount)[0]
  if (fastest)
    out.push({
      id: 'fastest',
      icon: '⚡',
      label: 'Schnellster Sieg',
      value: `${Math.ceil(fastest.game.plyCount / 2)} Züge`,
      detail: `gegen ${fastest.side.opponent.username}, ${date(fastest.game.playedAt)}`,
    })

  const longest = [...games].sort((a, b) => b.game.plyCount - a.game.plyCount)[0]
  if (longest)
    out.push({
      id: 'longest',
      icon: '🏃',
      label: 'Längste Partie',
      value: `${Math.ceil(longest.game.plyCount / 2)} Züge`,
      detail: `gegen ${longest.side.opponent.username}, ${date(longest.game.playedAt)}`,
    })

  const best = [...(profile?.accuracyHistory ?? [])].sort((a, b) => b.accuracy - a.accuracy)[0]
  if (best)
    out.push({
      id: 'accuracy',
      icon: '💎',
      label: 'Beste Genauigkeit',
      value: `${best.accuracy.toFixed(1)} %`,
      detail: `${best.color === 'white' ? 'mit Weiß' : 'mit Schwarz'}, ${date(best.playedAt)}`,
    })

  const peak = games
    .filter((g) => g.side.me.rating != null)
    .sort((a, b) => b.side.me.rating! - a.side.me.rating!)[0]
  if (peak)
    out.push({
      id: 'peak',
      icon: '📈',
      label: 'Höchstes Rating',
      value: String(peak.side.me.rating),
      detail: `${peak.game.timeClass}, ${date(peak.game.playedAt)}`,
    })
  return out
}

/** German names for the backend's tactic motifs (Lichess theme ids). */
const MOTIF_NAMES: { [id: string]: string } = {
  fork: 'Gabel',
  mate: 'Matt',
  enPassant: 'En passant',
  defensiveMove: 'Verteidigungszug',
  smotheredMate: 'Ersticktes Matt',
  pin: 'Fesselung',
  skewer: 'Spieß',
  hangingPiece: 'Hängende Figur',
  discoveredAttack: 'Abzugsangriff',
  doubleCheck: 'Doppelschach',
  mateIn1: 'Matt in 1',
  mateIn2: 'Matt in 2',
  mateIn3: 'Matt in 3',
  backRankMate: 'Grundreihenmatt',
  trappedPiece: 'Gefangene Figur',
  deflection: 'Ablenkung',
  attraction: 'Hinlenkung',
  sacrifice: 'Opfer',
  promotion: 'Umwandlung',
  advancedPawn: 'Weit vorgerückter Bauer',
  exposedKing: 'Offener König',
  kingsideAttack: 'Königsangriff',
  zugzwang: 'Zugzwang',
  intermezzo: 'Zwischenzug',
  quietMove: 'Stiller Zug',
  xRayAttack: 'Röntgenangriff',
  capturingDefender: 'Verteidiger schlagen',
  clearance: 'Räumung',
  interference: 'Verstellung',
}

export const motifName = (id: string) =>
  MOTIF_NAMES[id] ?? id.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase())
