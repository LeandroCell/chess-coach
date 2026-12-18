// Picks the 490 puzzles of the puzzle leagues (src/league/leagues.ts) from the local
// puzzle database and writes src/league/puzzles/<league>.json.
//
//   node scripts/gen-league-puzzles.mjs <path to chess-coach.db>
//
// Source: the Lichess puzzle database (CC0). The choice is seeded, so the same database
// gives the same files. Changing them moves the puzzles under players' saved progress.
import { writeFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { Chess } from 'chess.js'
import { LEAGUES, PUZZLES_PER_STATION as TEN } from '../src/league/leagues.ts'

const dbPath = process.argv[2]
if (!dbPath) throw new Error('usage: node scripts/gen-league-puzzles.mjs <chess-coach.db>')
const db = new DatabaseSync(dbPath, { readOnly: true })

/** Small seeded random generator (mulberry32). */
let seed = 20261218
function random() {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

const WELL_TESTED = `p.source = 'lichess' and p.popularity >= 80 and p.plays >= 100`
const byTheme = db.prepare(
  `select p.id, p.fen, p.moves, p.rating, p.themes from puzzles p
   join puzzle_themes t on t.puzzle_id = p.id
   where t.theme = ? and ${WELL_TESTED} and p.rating >= ? and p.rating < ? order by p.id`,
)
const mixed = db.prepare(
  `select p.id, p.fen, p.moves, p.rating, p.themes from puzzles p
   where ${WELL_TESTED} and p.rating >= ? and p.rating < ? order by p.id`,
)

/** Plays the solution through; returns whether it ends in checkmate. Throws on illegal moves. */
function endsInMate({ fen, moves }) {
  const chess = new Chess(fen)
  for (const uci of moves.split(' '))
    chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
  return chess.isCheckmate()
}

const used = new Set()
for (const [index, league] of LEAGUES.entries()) {
  const picked = []
  for (const { theme } of league.stations) {
    const { ratingMin: min, ratingMax: max } = league
    const rows = theme ? byTheme.all(theme, min, max) : mixed.all(min + (max - min) * 0.4, max)
    // Short lines at first; motifs other than a mate in 1 need at least two own moves.
    const longest = index < 3 ? 6 : index < 5 ? 8 : 10
    const pool = rows.filter((r) => {
      const count = r.moves.split(' ').length
      const short = theme === 'mateIn1' || theme === 'hangingPiece' || theme === 'backRankMate'
      return !used.has(r.id) && count <= longest && (short || count >= 4)
    })
    if (pool.length < TEN) throw new Error(`${league.id}/${theme}: only ${pool.length} puzzles`)
    // One puzzle from each tenth of the pool, so every station gets harder on the way.
    pool.sort((a, b) => a.rating - b.rating || (a.id < b.id ? -1 : 1))
    for (let i = 0; i < TEN; i++) {
      const from = Math.floor((pool.length * i) / TEN)
      const to = Math.floor((pool.length * (i + 1)) / TEN)
      const row = pool[from + Math.floor(random() * (to - from))]
      const mate = endsInMate(row)
      if (theme?.startsWith('mate') && !mate) throw new Error(`${row.id} is no mate`)
      used.add(row.id)
      picked.push([row.id, row.fen, row.moves, row.rating])
    }
    const ratings = picked.slice(-TEN).map((p) => p[3])
    console.log(league.id.padEnd(8), String(theme ?? 'mixed').padEnd(18), ratings.join(' '))
  }
  const lines = picked.map((p) => '  ' + JSON.stringify(p)).join(',\n')
  writeFileSync(
    new URL(`../src/league/puzzles/${league.id}.json`, import.meta.url),
    `[\n${lines}\n]\n`,
  )
}
console.log(used.size, 'puzzles')
