import type { PlayerProfile } from '../api/schema.gen.ts'
import { chronological, longestStreak, type MyGame } from './achievements.ts'
import { MODES } from './ratings.ts'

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

/** Counted from the game list (also the fallback without a profile). */
function ownOverview(games: readonly MyGame[]): Overview {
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

/**
 * Results, streaks and ratings from the backend profile where it has them,
 * else counted from the games. The profile knows only winning runs, so a
 * current losing run still comes from the games.
 */
export function overview(games: readonly MyGame[], profile?: PlayerProfile | null): Overview {
  const own = ownOverview(games)
  if (!profile?.results || !profile.streaks) return own
  const { wins, draws, losses } = profile.results.total
  const total = wins + draws + losses
  const ratings = (profile.ratingHistory ?? []).map((p) => p.rating)
  const winRun = profile.streaks.currentWinStreak
  return {
    games: total,
    wins,
    draws,
    losses,
    winRate: total ? Math.round((wins / total) * 100) : null,
    streak: winRun > 0 ? winRun : Math.min(own.streak, 0),
    bestStreak: profile.streaks.longestWinStreak,
    rating: ratings.at(-1) ?? own.rating,
    peakRating: profile.records?.highestRating?.rating ?? own.peakRating,
    ratingHistory: ratings.length ? ratings : own.ratingHistory,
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
const modeName = (id: string) => MODES.find((m) => m.id === id)?.label ?? id

/** Personal bests: from the profile where the backend has them, the rest from the games. */
export function records(games: readonly MyGame[], profile: PlayerProfile | null): Record[] {
  const out: Record[] = []
  const won = games.filter((g) => g.side.outcome === 'win')
  const backend = profile?.records
  const opponentIn = (gameId: string) => games.find((g) => g.game.id === gameId)?.side.opponent
  const against = (gameId: string) => {
    const opponent = opponentIn(gameId)
    return opponent ? `gegen ${opponent.username}, ` : ''
  }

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

  if (backend?.strongestOpponentBeaten)
    out.push({
      id: 'beaten',
      icon: '🏆',
      label: 'Stärkster besiegter Gegner',
      value: String(backend.strongestOpponentBeaten.rating),
      detail: `${backend.strongestOpponentBeaten.opponent}, ${date(backend.strongestOpponentBeaten.playedAt)}`,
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

  if (backend?.fastestMate)
    out.push({
      id: 'mate',
      icon: '♚',
      label: 'Schnellstes Checkmate',
      value: `${backend.fastestMate.moves} Züge`,
      detail: `${against(backend.fastestMate.gameId)}${date(backend.fastestMate.playedAt)}`,
    })

  const longest = [...games].sort((a, b) => b.game.plyCount - a.game.plyCount)[0]
  if (backend?.longestGame)
    out.push({
      id: 'longest',
      icon: '🏃',
      label: 'Längste Partie',
      value: `${backend.longestGame.moves} Züge`,
      detail: `${against(backend.longestGame.gameId)}${date(backend.longestGame.playedAt)}`,
    })
  else if (longest)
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
  if (backend?.highestRating)
    out.push({
      id: 'peak',
      icon: '📈',
      label: 'Höchstes Rating',
      value: String(backend.highestRating.rating),
      detail: `${modeName(backend.highestRating.timeClass)}, ${date(backend.highestRating.playedAt)}`,
    })
  else if (peak)
    out.push({
      id: 'peak',
      icon: '📈',
      label: 'Höchstes Rating',
      value: String(peak.side.me.rating),
      detail: `${modeName(peak.game.timeClass)}, ${date(peak.game.playedAt)}`,
    })
  return out
}

/** German names for the backend's tactic motifs (Lichess theme ids). */
const MOTIF_NAMES: { [id: string]: string } = {
  fork: 'Gabel',
  mate: 'Checkmate',
  enPassant: 'En passant',
  defensiveMove: 'Verteidigungszug',
  smotheredMate: 'Ersticktes Matt',
  pin: 'Fesselung',
  skewer: 'Spieß',
  hangingPiece: 'Hängende Figur',
  discoveredAttack: 'Abzugsangriff',
  doubleCheck: 'Doppelschach',
  mateIn1: 'Mate in 1',
  mateIn2: 'Mate in 2',
  mateIn3: 'Mate in 3',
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
