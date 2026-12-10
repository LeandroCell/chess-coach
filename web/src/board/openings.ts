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
 * Deliberately small: families and popular systems, not every variation.
 */
const LINES: [name: string, ...moves: string[][]][] = [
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
]

/** Piece placement + side to move: equal for transposed move orders. */
const positionKey = (fen: string) => fen.split(' ').slice(0, 2).join(' ')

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
