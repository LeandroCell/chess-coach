// Picks the puzzles for the duel and the storm (src/league/arena/) from the local puzzle
// database: 150 mixed ones per league, none of which is in the league itself.
//
//   node scripts/gen-arena-puzzles.mjs <path to chess-coach.db>
//
// Source: the Lichess puzzle database (CC0). Run gen-league-puzzles.mjs first.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { LEAGUES } from '../src/league/leagues.ts'

const PER_LEAGUE = 150
const dbPath = process.argv[2]
if (!dbPath) throw new Error('usage: node scripts/gen-arena-puzzles.mjs <chess-coach.db>')
const db = new DatabaseSync(dbPath, { readOnly: true })
const base = new URL('../src/league/', import.meta.url)
const taken = new Set(
  LEAGUES.flatMap(({ id }) =>
    JSON.parse(readFileSync(new URL(`puzzles/${id}.json`, base), 'utf8')).map((row) => row[0]),
  ),
)
const query = db.prepare(
  `select id, fen, moves, rating from puzzles
   where source = 'lichess' and popularity >= 85 and plays >= 200
   and rating >= ? and rating < ? order by rating, id`,
)
mkdirSync(new URL('arena/', base), { recursive: true })
for (const [index, league] of LEAGUES.entries()) {
  // Played against the clock: one or two own moves, three in the upper leagues.
  const longest = index < 3 ? 4 : 6
  const pool = query
    .all(league.ratingMin, league.ratingMax)
    .filter((r) => !taken.has(r.id) && r.moves.split(' ').length <= longest)
  if (pool.length < PER_LEAGUE) throw new Error(`${league.id}: only ${pool.length} puzzles`)
  // Evenly spread over the ratings, so the same database gives the same file.
  const rows = Array.from({ length: PER_LEAGUE }, (_, i) => {
    const r = pool[Math.floor(((i + 0.5) * pool.length) / PER_LEAGUE)]
    return [r.id, r.fen, r.moves, r.rating]
  })
  const lines = rows.map((r) => '  ' + JSON.stringify(r)).join(',\n')
  writeFileSync(new URL(`arena/${league.id}.json`, base), `[\n${lines}\n]\n`)
  console.log(league.id.padEnd(8), pool.length, 'found,', rows[0][3], 'to', rows.at(-1)[3])
}
