import { LEAGUES, PUZZLES_PER_STATION } from './leagues.ts'

/** A puzzle of the league; `moves[0]` is the opponent's move, then player and opponent alternate. */
export interface LeaguePuzzle {
  id: string
  fen: string
  moves: string[]
  /** Lichess scale. */
  rating: number
}

type Row = [id: string, fen: string, moves: string, rating: number]

// One file per league, loaded when the league is opened.
const files = import.meta.glob<Row[]>(['./puzzles/*.json', './arena/*.json'], {
  import: 'default',
})

async function load(folder: 'puzzles' | 'arena', league: number): Promise<LeaguePuzzle[]> {
  const rows = await files[`./${folder}/${LEAGUES[league].id}.json`]()
  return rows.map(([id, fen, moves, rating]) => ({ id, fen, moves: moves.split(' '), rating }))
}

export const loadLeaguePuzzles = (league: number) => load('puzzles', league)
/** 150 others of the same strength, for the duel and the storm; easiest first. */
export const loadArenaPuzzles = (league: number) => load('arena', league)

/** Position of a puzzle in its league's file. */
export const puzzleIndex = (station: number, number: number) =>
  station * PUZZLES_PER_STATION + number
