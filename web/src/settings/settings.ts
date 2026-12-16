/**
 * User settings: what they are, their defaults, and how they are stored.
 * Kept in localStorage (this browser only); nothing goes to the backend.
 */
import { DEFAULT_VOICE, VOICES, type VoiceId } from '../explain/voices.ts'

export interface BoardTheme {
  id: string
  name: string
  light: string
  dark: string
}

/** Board colors. Plain CSS colors, so every theme is our own and license-free. */
export const BOARD_THEMES = [
  { id: 'wood', name: 'Holz', light: '#f0d9b5', dark: '#b58863' },
  { id: 'green', name: 'Turnier', light: '#eeeed2', dark: '#769656' },
  { id: 'ocean', name: 'Ozean', light: '#dee3e6', dark: '#8ca2ad' },
  { id: 'ice', name: 'Eis', light: '#e8edf9', dark: '#9fb1d6' },
  { id: 'stone', name: 'Stein', light: '#d8d6cf', dark: '#8f8a80' },
  { id: 'walnut', name: 'Walnuss', light: '#e3c39d', dark: '#8b5a2b' },
  { id: 'olive', name: 'Olive', light: '#e4e3c4', dark: '#9a9a5c' },
  { id: 'coral', name: 'Koralle', light: '#f3e0d6', dark: '#d08a72' },
  { id: 'lavender', name: 'Lavendel', light: '#ece6f5', dark: '#9b86c0' },
  { id: 'mint', name: 'Minze', light: '#e2f2ea', dark: '#7fb69b' },
  { id: 'sand', name: 'Wüste', light: '#f2e6c9', dark: '#c9a66b' },
  { id: 'cherry', name: 'Kirsche', light: '#f1d3c9', dark: '#a8463d' },
  { id: 'teal', name: 'Petrol', light: '#d5e8e6', dark: '#3f8a87' },
  { id: 'graphite', name: 'Graphit', light: '#b9b9b9', dark: '#6e6e6e' },
  { id: 'night', name: 'Nacht', light: '#8a96a8', dark: '#4b5568' },
] as const satisfies readonly BoardTheme[]

export type BoardThemeId = (typeof BOARD_THEMES)[number]['id']

/** Piece sets. All but "Klassisch" are our own shapes (scripts/gen-pieces.mjs). */
export const PIECE_SETS = [
  { id: 'weich', name: 'Weich', hint: 'Rund, kräftige Kontur, sanft schattiert' },
  { id: 'cburnett', name: 'Klassisch', hint: 'Die bekannten Lichess-Figuren' },
  { id: 'knubbel', name: 'Knubbel', hint: 'Rund, mit Kulleraugen' },
  { id: 'kristall', name: 'Kristall', hint: 'Geschliffene Edelsteine' },
  { id: 'bauhaus', name: 'Bauhaus', hint: 'Kreis, Dreieck, Quadrat' },
  { id: 'pixel', name: 'Pixel', hint: 'Wie im 8-Bit-Spiel' },
  { id: 'chips', name: 'Spielsteine', hint: 'Runde Steine mit Symbol' },
] as const

export type PieceSetId = (typeof PIECE_SETS)[number]['id']

export const NOTATIONS = [
  { id: 'en', name: 'Englisch', example: 'Nf3' },
  { id: 'de', name: 'Deutsch', example: 'Sf3' },
  { id: 'figurine', name: 'Figuren', example: '♘f3' },
] as const

export type NotationId = (typeof NOTATIONS)[number]['id']

export const ACCENTS = [
  { id: 'copper', name: 'Kupfer', color: '#b58863' },
  { id: 'green', name: 'Grün', color: '#5d9948' },
  { id: 'blue', name: 'Blau', color: '#4a7fc1' },
  { id: 'violet', name: 'Violett', color: '#8a63c9' },
  { id: 'red', name: 'Rot', color: '#c9534a' },
  { id: 'gold', name: 'Gold', color: '#c99a2e' },
] as const

export type AccentId = (typeof ACCENTS)[number]['id']

/** Page backgrounds, drawn in backdrops.css. */
export const BACKDROPS = [
  { id: 'ember', name: 'Glut', hint: 'Langsam ziehende Glut in der Akzentfarbe' },
  { id: 'board', name: 'Großes Brett', hint: 'Ein riesiges Brett rollt auf dich zu' },
  { id: 'stars', name: 'Sternennacht', hint: 'Funkelnder Nachthimmel' },
  { id: 'pieces', name: 'Figuren', hint: 'Große Figuren schweben vorbei' },
  { id: 'neon', name: 'Neon', hint: 'Leuchtendes Gitter unter tiefer Sonne' },
  { id: 'club', name: 'Clubraum', hint: 'Dunkles Holz unter warmer Lampe' },
  { id: 'plain', name: 'Schlicht', hint: 'Nur Schwarz, ohne alles' },
] as const

export type BackdropId = (typeof BACKDROPS)[number]['id']

export const AUTO_IMPORT_MINUTES = [1, 3, 5, 10, 15] as const

export interface Settings {
  boardTheme: BoardThemeId
  pieceSet: PieceSetId
  /** Rank and file labels on the board. */
  coordinates: boolean
  /** Label size factor, 0.7 to 1.5. */
  coordScale: number
  /** Dots on the squares a picked-up piece can move to. */
  showDests: boolean
  /** Queue a move while the coach is still thinking. */
  premoves: boolean
  highlightLastMove: boolean
  /** Piece animation in milliseconds, 0 = off. */
  animationMs: number
  /** Stockfish evaluation bar next to every board. */
  showEvalBar: boolean
  /** Green arrow for the engine's best move in the replay. */
  showBestMove: boolean
  /** Confetti and banner when you win (replay) or someone is mated (free board). */
  winCelebration: boolean
  notation: NotationId
  /** Time spent per move in the replay move list. */
  showMoveTimes: boolean
  appTheme: 'system' | 'light' | 'dark'
  accent: AccentId
  /** Page background design. */
  backdrop: BackdropId
  /** Empty = VITE_CHESSCOM_USERNAME from .env.local. */
  chesscomUsername: string
  autoImport: boolean
  autoImportMinutes: (typeof AUTO_IMPORT_MINUTES)[number]
  /** Strength of the coach opponent on the free board, chess.com-like Elo. */
  coachElo: number
  /** Colour you take against the coach. */
  coachColor: 'white' | 'black' | 'random'
  /** Which engine plays the coach's moves (`auto`: Maia within its range, else Stockfish;
   *  `own`: our own Rust engine). */
  coachEngine: 'auto' | 'stockfish' | 'maia' | 'own'
  /** Coach reads its comments and explanations aloud (browser speech, offline). */
  speech: boolean
  /** Button "Ausführlicher erklären" asks the backend's language model (costs a little with Claude). */
  llmExplain: boolean
  /** Which German voice reads aloud (voices.ts). */
  coachVoice: VoiceId
  /** Loudness of the voice: 1 = normalised to full scale, above that compressed louder. */
  speechVolume: number
}

export const DEFAULT_SETTINGS: Settings = {
  boardTheme: 'wood',
  pieceSet: 'weich',
  coordinates: true,
  coordScale: 1,
  showDests: true,
  premoves: true,
  highlightLastMove: true,
  animationMs: 200,
  showEvalBar: true,
  showBestMove: true,
  winCelebration: true,
  notation: 'en',
  showMoveTimes: true,
  appTheme: 'system',
  accent: 'copper',
  backdrop: 'ember',
  chesscomUsername: '',
  autoImport: true,
  autoImportMinutes: 3,
  coachElo: 400,
  coachColor: 'white',
  coachEngine: 'auto',
  speech: true,
  llmExplain: false,
  coachVoice: DEFAULT_VOICE,
  speechVolume: 1.5,
}

export const STORAGE_KEY = 'chess-coach.settings.v1'

const oneOf =
  <T>(options: readonly T[]) =>
  (value: unknown): value is T =>
    options.includes(value as T)
const ids = <T extends { id: string }>(list: readonly T[]) => list.map((item) => item.id)
const isBool = (value: unknown): value is boolean => typeof value === 'boolean'
const inRange = (min: number, max: number) => (value: unknown) =>
  typeof value === 'number' && value >= min && value <= max

/** Check per field; anything stored by an older version or edited by hand falls back to the default. */
const VALID: { [K in keyof Settings]: (value: unknown) => boolean } = {
  boardTheme: oneOf(ids(BOARD_THEMES)),
  pieceSet: oneOf(ids(PIECE_SETS)),
  coordinates: isBool,
  coordScale: inRange(0.7, 1.5),
  showDests: isBool,
  premoves: isBool,
  highlightLastMove: isBool,
  animationMs: inRange(0, 600),
  showEvalBar: isBool,
  showBestMove: isBool,
  winCelebration: isBool,
  notation: oneOf(ids(NOTATIONS)),
  showMoveTimes: isBool,
  appTheme: oneOf(['system', 'light', 'dark']),
  accent: oneOf(ids(ACCENTS)),
  backdrop: oneOf(ids(BACKDROPS)),
  chesscomUsername: (value) => typeof value === 'string' && value.length <= 50,
  autoImport: isBool,
  autoImportMinutes: oneOf(AUTO_IMPORT_MINUTES),
  coachElo: inRange(100, 3200),
  coachColor: oneOf(['white', 'black', 'random']),
  coachEngine: oneOf(['auto', 'stockfish', 'maia', 'own']),
  speech: isBool,
  llmExplain: isBool,
  coachVoice: oneOf(ids(VOICES)),
  speechVolume: inRange(0, 3),
}

/** Stored JSON -> settings; unknown or invalid fields are ignored. */
export function parseSettings(raw: string | null): Settings {
  const settings = { ...DEFAULT_SETTINGS }
  if (!raw) return settings
  let stored: unknown
  try {
    stored = JSON.parse(raw)
  } catch {
    return settings
  }
  if (typeof stored !== 'object' || stored === null) return settings
  for (const key of Object.keys(VALID) as (keyof Settings)[]) {
    const value = (stored as Record<string, unknown>)[key]
    if (VALID[key](value)) Object.assign(settings, { [key]: value })
  }
  return settings
}

/** Own Chess.com name: from the settings, else from .env.local; null if neither is set. */
export function myUsername(settings: Settings): string | null {
  return settings.chesscomUsername.trim() || import.meta.env.VITE_CHESSCOM_USERNAME?.trim() || null
}

export const boardTheme = (id: BoardThemeId): BoardTheme =>
  BOARD_THEMES.find((theme) => theme.id === id) ?? BOARD_THEMES[0]

export const accentColor = (id: AccentId): string =>
  (ACCENTS.find((accent) => accent.id === id) ?? ACCENTS[0]).color

const GERMAN: Record<string, string> = { K: 'K', Q: 'D', R: 'T', B: 'L', N: 'S' }
const FIGURINE: Record<string, string> = { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘' }

/** "Nxf3+" in the chosen notation: "Sxf3+" or "♘xf3+". Only uppercase SAN letters are pieces. */
export function formatSan(san: string, notation: NotationId): string {
  if (notation === 'en') return san
  const map = notation === 'de' ? GERMAN : FIGURINE
  return san.replace(/[KQRBN]/g, (letter) => map[letter])
}
