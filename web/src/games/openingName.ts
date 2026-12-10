/**
 * Short opening name for display: "Queens Pawn Opening Accelerated London System 2...Nf6 3.e3"
 * becomes "London System". Only a naming helper for the UI, no chess logic.
 *
 * Known openings are checked in order, so specific systems (London) win over
 * the generic family they belong to (Queen's Pawn Opening).
 */
const KNOWN_OPENINGS: [label: string, ...patterns: string[]][] = [
  // 1.d4 systems
  ['London System', 'london system'],
  ['Jobava London', 'jobava london'],
  ['Colle System', 'colle system', 'colle zukertort'],
  ['Stonewall Attack', 'stonewall attack'],
  ['Trompowsky Attack', 'trompowsky'],
  ['Torre Attack', 'torre attack'],
  ['Catalan Opening', 'catalan'],
  ["Queen's Gambit Declined", 'queens gambit declined'],
  ["Queen's Gambit Accepted", 'queens gambit accepted'],
  ["Queen's Gambit", 'queens gambit'],
  ['Semi-Slav Defense', 'semi slav'],
  ['Slav Defense', 'slav defense'],
  ['Nimzo-Indian Defense', 'nimzo indian'],
  ["Queen's Indian Defense", 'queens indian'],
  ["King's Indian Attack", 'kings indian attack'],
  ["King's Indian Defense", 'kings indian'],
  ['Grünfeld Defense', 'grunfeld', 'gruenfeld', 'grünfeld'],
  ['Dutch Defense', 'dutch defense'],
  ['Benko Gambit', 'benko gambit'],
  ['Benoni Defense', 'benoni'],
  ['Budapest Gambit', 'budapest'],
  ['Englund Gambit', 'englund'],
  // Flank openings
  ['English Opening', 'english opening'],
  ['Réti Opening', 'reti opening', 'réti opening'],
  ["Bird's Opening", 'birds opening'],
  ["Van 't Kruijs Opening", 'van t kruijs', 'van kruijs'],
  // 1.e4, everything but 1...e5
  ['Sicilian Defense', 'sicilian defense'],
  ['French Defense', 'french defense'],
  ['Caro-Kann Defense', 'caro kann'],
  ['Scandinavian Defense', 'scandinavian'],
  ['Pirc Defense', 'pirc'],
  ['Modern Defense', 'modern defense'],
  ['Alekhine Defense', 'alekhine'],
  ["Owen's Defense", 'owens defense', 'owen defense'],
  ['Nimzowitsch Defense', 'nimzowitsch defense'],
  // 1.e4 e5
  ['Ruy Lopez', 'ruy lopez', 'spanish game'],
  ['Italian Game', 'italian game', 'giuoco piano'],
  ['Two Knights Defense', 'two knights defense'],
  ['Scotch Gambit', 'scotch gambit'],
  ['Scotch Game', 'scotch game'],
  ['Four Knights Game', 'four knights game'],
  ['Petrov Defense', 'petrovs defense', 'petrov defense', 'russian game'],
  ['Philidor Defense', 'philidor'],
  ["King's Gambit", 'kings gambit'],
  ['Vienna Game', 'vienna game'],
  ["Bishop's Opening", 'bishops opening'],
  ['Danish Gambit', 'danish gambit'],
  ['Ponziani Opening', 'ponziani'],
  ['Center Game', 'center game'],
  ['Elephant Gambit', 'elephant gambit'],
  ['Latvian Gambit', 'latvian gambit'],
  // Generic families last
  ["King's Pawn Opening", 'kings pawn'],
  ["Queen's Pawn Opening", 'queens pawn'],
  ['Indian Game', 'indian game', 'indian defense'],
]

/** Lowercase, without apostrophes, hyphens and colons, single spaces. */
const normalize = (name: string) =>
  name.toLowerCase().replace(/['’]/g, '').replace(/[-:,]/g, ' ').replace(/\s+/g, ' ').trim()

const FAMILY_WORD = /^(opening|defense|defence|game|gambit|attack|system)$/i

/**
 * Unknown names: drop move numbers ("3.Nf3", "2...d6") and keep everything up to
 * the first family word ("Opening", "Defense", ...).
 */
function fallback(name: string): string {
  const words = name
    .replace(/:.*$/, '')
    .split(/\s+/)
    .filter((w) => w && !/\d/.test(w))
  const end = words.findIndex((w) => FAMILY_WORD.test(w))
  return (end >= 0 ? words.slice(0, end + 1) : words).join(' ')
}

export function openingName(name: string | null | undefined): string {
  if (!name?.trim()) return 'Unbekannte Eröffnung'
  const normalized = normalize(name)
  const known = KNOWN_OPENINGS.find(([, ...patterns]) =>
    patterns.some((p) => normalized.includes(p)),
  )
  return known ? known[0] : fallback(name) || name
}

/** Words that only name the generic family a variation hangs off ("Queens Pawn Opening ..."). */
const GENERIC_WORDS = new Set(['kings', 'queens', 'pawn', 'opening', 'game'])

export interface OpeningDetail {
  /** Short family name, as in `openingName`. */
  family: string
  /** Named variation, e.g. "Modern Variation"; null if the name has none. */
  variation: string | null
  /** Moves that end the name, e.g. "3.Nf3 Nxd5"; null if none. */
  moves: string | null
}

/**
 * Splits a Chess.com opening name into family, variation and the moves it ends with:
 * "Scandinavian Defense Modern Variation 3.Nf3 Nxd5" ->
 * { family: "Scandinavian Defense", variation: "Modern Variation", moves: "3.Nf3 Nxd5" }.
 * Words already in the family name are dropped from the variation.
 */
export function openingDetail(name: string | null | undefined): OpeningDetail {
  const family = openingName(name)
  if (!name?.trim()) return { family, variation: null, moves: null }

  const known = KNOWN_OPENINGS.find(([label]) => label === family)
  const familyWords = new Set(
    [family, ...(known?.slice(1) ?? [])].flatMap((text) => normalize(text).split(' ')),
  )
  const words = name.replace(/:/g, ' ').split(/\s+/).filter(Boolean)
  const firstMove = words.findIndex((w) => /\d/.test(w))
  const named = firstMove >= 0 ? words.slice(0, firstMove) : words
  const moves = firstMove >= 0 ? words.slice(firstMove) : []

  const variation = named
    .filter((w) => {
      const n = normalize(w).replace(/ /g, '')
      return !familyWords.has(n) && !GENERIC_WORDS.has(n)
    })
    .join(' ')

  return {
    family,
    variation: variation || null,
    moves: moves.length ? moves.join(' ').replace(/\.\.\./g, '…') : null,
  }
}
