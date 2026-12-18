/**
 * The puzzle leagues: seven of them, named after the pieces. Each league is one
 * march of seven stations with ten puzzles each. The player's own piece shows the
 * rank: finishing a league promotes it to the piece of the next one.
 *
 * The puzzles per league are picked by scripts/gen-league-puzzles.mjs, which reads
 * the rating bands and themes from here.
 */
export type AttackId = 'slam' | 'fork' | 'crush' | 'spear' | 'reveal' | 'pin' | 'any'
export type PieceCode = 'P' | 'N' | 'B' | 'R' | 'Q' | 'K'

export interface Station {
  /** Lichess theme of the puzzles; null = mixed. */
  theme: string | null
  label: string
  /** How an enemy of this station is beaten in the march. */
  attack: AttackId
  /** The tenth enemy. */
  boss: PieceCode
}

export interface League {
  id: string
  name: string
  /** The player's piece in this league. */
  piece: PieceCode
  /** What the piece becomes at the end, and what is shouted then. */
  becomes: PieceCode
  shout: string
  /** Puzzle ratings on the Lichess scale. */
  ratingMin: number
  ratingMax: number
  stations: readonly Station[]
}

export const STATIONS_PER_LEAGUE = 7
export const PUZZLES_PER_STATION = 10

const STATION: Record<string, Omit<Station, 'boss'>> = {
  mateIn1: { theme: 'mateIn1', label: 'Mate in 1', attack: 'slam' },
  mateIn2: { theme: 'mateIn2', label: 'Mate in 2', attack: 'crush' },
  mateIn3: { theme: 'mateIn3', label: 'Mate in 3', attack: 'crush' },
  backRankMate: { theme: 'backRankMate', label: 'Grundreihenmatt', attack: 'spear' },
  hangingPiece: { theme: 'hangingPiece', label: 'Hängende Figur', attack: 'slam' },
  fork: { theme: 'fork', label: 'Gabel', attack: 'fork' },
  skewer: { theme: 'skewer', label: 'Spieß', attack: 'spear' },
  pin: { theme: 'pin', label: 'Fesselung', attack: 'pin' },
  discoveredAttack: { theme: 'discoveredAttack', label: 'Abzugsangriff', attack: 'reveal' },
  discoveredCheck: { theme: 'discoveredCheck', label: 'Abzugsschach', attack: 'reveal' },
  promotion: { theme: 'promotion', label: 'Umwandlung', attack: 'slam' },
  endgame: { theme: 'endgame', label: 'Endspiel', attack: 'crush' },
  rookEndgame: { theme: 'rookEndgame', label: 'Turmendspiel', attack: 'spear' },
  sacrifice: { theme: 'sacrifice', label: 'Opfer', attack: 'reveal' },
  deflection: { theme: 'deflection', label: 'Ablenkung', attack: 'fork' },
  attraction: { theme: 'attraction', label: 'Hinlenkung', attack: 'pin' },
  kingsideAttack: { theme: 'kingsideAttack', label: 'Königsangriff', attack: 'crush' },
  quietMove: { theme: 'quietMove', label: 'Stiller Zug', attack: 'pin' },
  defensiveMove: { theme: 'defensiveMove', label: 'Verteidigung', attack: 'slam' },
  mixed: { theme: null, label: 'Gemischt', attack: 'any' },
}

const BOSSES: readonly PieceCode[] = ['N', 'R', 'B', 'Q', 'R', 'N', 'K']
const stations = (...ids: string[]): Station[] =>
  ids.map((id, i) => ({ ...STATION[id], boss: BOSSES[i] }))

export const LEAGUES: readonly League[] = [
  {
    id: 'pawn',
    name: 'Bauernliga',
    piece: 'P',
    becomes: 'N',
    shout: 'Springer!',
    ratingMin: 400,
    ratingMax: 700,
    stations: stations(
      'mateIn1',
      'hangingPiece',
      'backRankMate',
      'fork',
      'mateIn2',
      'endgame',
      'mixed',
    ),
  },
  {
    id: 'knight',
    name: 'Springerliga',
    piece: 'N',
    becomes: 'B',
    shout: 'Läufer!',
    ratingMin: 700,
    ratingMax: 950,
    stations: stations(
      'fork',
      'backRankMate',
      'mateIn2',
      'skewer',
      'discoveredAttack',
      'promotion',
      'mixed',
    ),
  },
  {
    id: 'bishop',
    name: 'Läuferliga',
    piece: 'B',
    becomes: 'R',
    shout: 'Turm!',
    ratingMin: 950,
    ratingMax: 1200,
    stations: stations(
      'pin',
      'skewer',
      'fork',
      'mateIn2',
      'deflection',
      'discoveredAttack',
      'mixed',
    ),
  },
  {
    id: 'rook',
    name: 'Turmliga',
    piece: 'R',
    becomes: 'Q',
    shout: 'Dame!',
    ratingMin: 1200,
    ratingMax: 1500,
    stations: stations(
      'rookEndgame',
      'pin',
      'sacrifice',
      'discoveredCheck',
      'mateIn3',
      'deflection',
      'mixed',
    ),
  },
  {
    id: 'queen',
    name: 'Damenliga',
    piece: 'Q',
    becomes: 'K',
    shout: 'König!',
    ratingMin: 1500,
    ratingMax: 1800,
    stations: stations(
      'kingsideAttack',
      'attraction',
      'fork',
      'sacrifice',
      'mateIn3',
      'discoveredAttack',
      'mixed',
    ),
  },
  {
    id: 'king',
    name: 'Königsliga',
    piece: 'K',
    becomes: 'K',
    shout: 'Legende!',
    ratingMin: 1800,
    ratingMax: 2150,
    stations: stations(
      'defensiveMove',
      'discoveredCheck',
      'quietMove',
      'deflection',
      'attraction',
      'rookEndgame',
      'mixed',
    ),
  },
  {
    id: 'legend',
    name: 'Legendenliga',
    piece: 'K',
    becomes: 'K',
    shout: 'Unsterblich!',
    ratingMin: 2150,
    ratingMax: 2800,
    stations: stations(
      'pin',
      'sacrifice',
      'quietMove',
      'promotion',
      'discoveredAttack',
      'defensiveMove',
      'mixed',
    ),
  },
]

/** The league a puzzle rating (Lichess scale) belongs to, as an index. */
export function leagueForRating(rating: number): number {
  const i = LEAGUES.findIndex((l) => rating < l.ratingMax)
  return i < 0 ? LEAGUES.length - 1 : i
}
