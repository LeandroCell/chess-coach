import { Chess } from 'chess.js'

/**
 * Names the opening of a move sequence played on our own board.
 *
 * Each entry is a line in SAN. chess.js plays every line once and we remember the
 * resulting position (piece placement + side to move). For a game we walk through
 * its positions and keep the last one that matches a known line. Matching positions
 * instead of move lists also catches transpositions (e.g. London via 1.d4 Nf6 2.Nf3 d5 3.Bf4).
 *
 * Names match the short names in the game list (src/games/openingName.ts).
 * Families, popular systems and their best-known variations ("Scotch Game: Classical Variation").
 */
export const LINES: readonly [name: string, ...moves: string[][]][] = [
  // First moves
  ["King's Pawn Opening", ['e4'], ['e4', 'e5']],
  ["Queen's Pawn Opening", ['d4'], ['d4', 'd5']],
  ['English Opening', ['c4']],
  ['Zukertort Opening', ['Nf3']],
  ['Réti Opening', ['Nf3', 'd5', 'c4']],
  ["Bird's Opening", ['f4']],
  ["Van 't Kruijs Opening", ['e3']],
  // Rare first moves, so every game gets a name from move one
  ['Mieses Opening', ['d3']],
  ['Van Geet Opening', ['Nc3']],
  ['Hungarian Opening', ['g3']],
  ['Nimzo-Larsen Attack', ['b3']],
  ['Polish Opening', ['b4']],
  ['Saragossa Opening', ['c3']],
  ['Barnes Opening', ['f3']],
  ['Grob Opening', ['g4']],
  ['Anderssen Opening', ['a3']],
  ['Ware Opening', ['a4']],
  ['Clemenz Opening', ['h3']],
  ['Kádas Opening', ['h4']],
  ['Durkin Opening', ['Na3']],
  ['Amar Opening', ['Nh3']],
  // 1.e4, everything but 1...e5
  ['Sicilian Defense', ['e4', 'c5']],
  ['French Defense', ['e4', 'e6']],
  ['Caro-Kann Defense', ['e4', 'c6']],
  ['Scandinavian Defense', ['e4', 'd5']],
  ['Pirc Defense', ['e4', 'd6', 'd4', 'Nf6']],
  ['Modern Defense', ['e4', 'g6']],
  ['Alekhine Defense', ['e4', 'Nf6']],
  ["Owen's Defense", ['e4', 'b6']],
  ['Nimzowitsch Defense', ['e4', 'Nc6']],
  // 1.e4 e5
  ['Ruy Lopez', ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']],
  ['Italian Game', ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']],
  ['Two Knights Defense', ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6']],
  ['Scotch Game', ['e4', 'e5', 'Nf3', 'Nc6', 'd4']],
  ['Scotch Gambit', ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Bc4']],
  ['Four Knights Game', ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6']],
  ['Ponziani Opening', ['e4', 'e5', 'Nf3', 'Nc6', 'c3']],
  ['Petrov Defense', ['e4', 'e5', 'Nf3', 'Nf6']],
  ['Philidor Defense', ['e4', 'e5', 'Nf3', 'd6']],
  ['Elephant Gambit', ['e4', 'e5', 'Nf3', 'd5']],
  ['Latvian Gambit', ['e4', 'e5', 'Nf3', 'f5']],
  ["King's Gambit", ['e4', 'e5', 'f4']],
  ['Vienna Game', ['e4', 'e5', 'Nc3']],
  ["Bishop's Opening", ['e4', 'e5', 'Bc4']],
  ['Center Game', ['e4', 'e5', 'd4', 'exd4', 'Qxd4']],
  ['Danish Gambit', ['e4', 'e5', 'd4', 'exd4', 'c3']],
  // 1.d4 d5
  ["Queen's Gambit", ['d4', 'd5', 'c4']],
  ["Queen's Gambit Declined", ['d4', 'd5', 'c4', 'e6']],
  ["Queen's Gambit Accepted", ['d4', 'd5', 'c4', 'dxc4']],
  ['Slav Defense', ['d4', 'd5', 'c4', 'c6']],
  ['Semi-Slav Defense', ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'e6']],
  [
    'London System',
    ['d4', 'd5', 'Bf4'],
    ['d4', 'Nf6', 'Bf4'],
    ['d4', 'd5', 'Nf3', 'Nf6', 'Bf4'],
    ['d4', 'Nf6', 'Nf3', 'e6', 'Bf4'],
    ['d4', 'Nf6', 'Nf3', 'g6', 'Bf4'],
    ['d4', 'd5', 'Bf4', 'Nf6', 'e3'],
    ['d4', 'd5', 'Bf4', 'Nf6', 'Nf3'],
  ],
  ['Jobava London', ['d4', 'd5', 'Nc3', 'Nf6', 'Bf4']],
  ['Colle System', ['d4', 'd5', 'Nf3', 'Nf6', 'e3', 'e6', 'Bd3']],
  // 1.d4 Nf6 and others
  ['Indian Game', ['d4', 'Nf6']],
  ['Trompowsky Attack', ['d4', 'Nf6', 'Bg5']],
  ['Torre Attack', ['d4', 'Nf6', 'Nf3', 'e6', 'Bg5']],
  ["King's Indian Defense", ['d4', 'Nf6', 'c4', 'g6']],
  ['Grünfeld Defense', ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5']],
  ['Nimzo-Indian Defense', ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4']],
  ["Queen's Indian Defense", ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'b6']],
  ['Catalan Opening', ['d4', 'Nf6', 'c4', 'e6', 'g3']],
  ['Benoni Defense', ['d4', 'Nf6', 'c4', 'c5']],
  ['Benko Gambit', ['d4', 'Nf6', 'c4', 'c5', 'd5', 'b5']],
  ['Budapest Gambit', ['d4', 'Nf6', 'c4', 'e5']],
  ['Dutch Defense', ['d4', 'f5']],
  ['Englund Gambit', ['d4', 'e5']],
  // Variations: "Family: Variation", checked after the family lines above, so the
  // deepest known position wins.
  ['Scotch Game: Classical Variation', ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Bc5']],
  ['Scotch Game: Schmidt Variation', ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Nf6']],
  [
    'Scotch Game: Mieses Variation',
    ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Nf6', 'Nxc6', 'bxc6', 'e5'],
  ],
  ['Scotch Game: Steinitz Variation', ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Qh4']],
  ['Italian Game: Giuoco Piano', ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5']],
  ['Italian Game: Evans Gambit', ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'b4']],
  [
    'Italian Game: Giuoco Pianissimo',
    ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'd3'],
    ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3'],
  ],
  ['Italian Game: Hungarian Defense', ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Be7']],
  ['Two Knights Defense: Knight Attack', ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5']],
  [
    'Two Knights Defense: Traxler Variation',
    ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'Bc5'],
  ],
  [
    'Two Knights Defense: Fried Liver Attack',
    ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Nxd5', 'Nxf7'],
  ],
  ['Ruy Lopez: Berlin Defense', ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6']],
  ['Ruy Lopez: Morphy Defense', ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6']],
  ['Ruy Lopez: Exchange Variation', ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Bxc6']],
  ['Ruy Lopez: Closed', ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7']],
  [
    'Ruy Lopez: Marshall Attack',
    [
      'e4',
      'e5',
      'Nf3',
      'Nc6',
      'Bb5',
      'a6',
      'Ba4',
      'Nf6',
      'O-O',
      'Be7',
      'Re1',
      'b5',
      'Bb3',
      'O-O',
      'c3',
      'd5',
    ],
  ],
  ['Petrov Defense: Classical Attack', ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'd6', 'Nf3', 'Nxe4']],
  ['Four Knights Game: Spanish Variation', ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6', 'Bb5']],
  ['Four Knights Game: Scotch Variation', ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6', 'd4']],
  ['Vienna Game: Vienna Gambit', ['e4', 'e5', 'Nc3', 'Nf6', 'f4']],
  ["King's Gambit Accepted", ['e4', 'e5', 'f4', 'exf4']],
  ["King's Gambit Declined", ['e4', 'e5', 'f4', 'Bc5']],
  ['Sicilian Defense: Alapin Variation', ['e4', 'c5', 'c3']],
  ['Sicilian Defense: Smith-Morra Gambit', ['e4', 'c5', 'd4', 'cxd4', 'c3']],
  ['Sicilian Defense: Closed', ['e4', 'c5', 'Nc3']],
  ['Sicilian Defense: Open', ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3']],
  [
    'Sicilian Defense: Najdorf Variation',
    ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'],
  ],
  [
    'Sicilian Defense: Dragon Variation',
    ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6'],
  ],
  [
    'Sicilian Defense: Classical Variation',
    ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'Nc6'],
  ],
  [
    'Sicilian Defense: Scheveningen Variation',
    ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'e6'],
  ],
  [
    'Sicilian Defense: Sveshnikov Variation',
    ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'e5'],
  ],
  ['Sicilian Defense: Accelerated Dragon', ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'g6']],
  ['French Defense: Advance Variation', ['e4', 'e6', 'd4', 'd5', 'e5']],
  ['French Defense: Exchange Variation', ['e4', 'e6', 'd4', 'd5', 'exd5']],
  ['French Defense: Tarrasch Variation', ['e4', 'e6', 'd4', 'd5', 'Nd2']],
  ['French Defense: Winawer Variation', ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Bb4']],
  ['French Defense: Classical Variation', ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Nf6']],
  ['Caro-Kann Defense: Advance Variation', ['e4', 'c6', 'd4', 'd5', 'e5']],
  ['Caro-Kann Defense: Exchange Variation', ['e4', 'c6', 'd4', 'd5', 'exd5', 'cxd5']],
  [
    'Caro-Kann Defense: Classical Variation',
    ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5'],
  ],
  ['Caro-Kann Defense: Two Knights Attack', ['e4', 'c6', 'Nc3', 'd5', 'Nf3']],
  ['Scandinavian Defense: Modern Variation', ['e4', 'd5', 'exd5', 'Nf6']],
  ['Scandinavian Defense: Main Line', ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5']],
  ['Scandinavian Defense: Gubinsky-Melts Defense', ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qd6']],
  ['Pirc Defense: Austrian Attack', ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6', 'f4']],
  [
    'Alekhine Defense: Four Pawns Attack',
    ['e4', 'Nf6', 'e5', 'Nd5', 'd4', 'd6', 'c4', 'Nb6', 'f4'],
  ],
  [
    "Queen's Gambit Declined: Exchange Variation",
    ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'cxd5', 'exd5'],
  ],
  [
    "Queen's Gambit Declined: Orthodox Defense",
    ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7'],
  ],
  ['Slav Defense: Exchange Variation', ['d4', 'd5', 'c4', 'c6', 'cxd5', 'cxd5']],
  [
    "King's Indian Defense: Classical Variation",
    ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5'],
  ],
  ['Nimzo-Indian Defense: Rubinstein Variation', ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'e3']],
  ['Dutch Defense: Leningrad Variation', ['d4', 'f5', 'g3', 'Nf6', 'Bg2', 'g6']],
  ['English Opening: Reversed Sicilian', ['c4', 'e5']],
  ['English Opening: Symmetrical Variation', ['c4', 'c5']],
]

/** Piece placement + side to move: equal for transposed move orders. */
export const positionKey = (fen: string) => fen.split(' ').slice(0, 2).join(' ')

let index: Map<string, string> | undefined

/** Position -> opening name, built once on first use. Throws on an illegal line. */
export function openingIndex(): Map<string, string> {
  if (index) return index
  index = new Map()
  for (const [name, ...lines] of LINES) {
    for (const line of lines) {
      const chess = new Chess()
      for (const san of line) chess.move(san)
      index.set(positionKey(chess.fen()), name)
    }
  }
  return index
}

let book: Set<string> | undefined

/** Every position on a known opening line, including the ones on the way. */
export function bookPositions(): Set<string> {
  if (book) return book
  book = new Set()
  for (const [, ...lines] of LINES) {
    for (const line of lines) {
      const chess = new Chess()
      for (const san of line) {
        chess.move(san)
        book.add(positionKey(chess.fen()))
      }
    }
  }
  return book
}

/** Opening of the game so far, or null if no known line was reached. */
export function detectOpening(moves: readonly { san: string }[]): string | null {
  const known = openingIndex()
  const chess = new Chess()
  let name: string | null = null
  for (const { san } of moves) {
    chess.move(san)
    name = known.get(positionKey(chess.fen())) ?? name
  }
  return name
}
