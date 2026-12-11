import type { PlayerProfile } from '../api/schema.gen.ts'
import { openingDetail } from '../games/openingName.ts'
import type { PuzzleStart } from '../puzzles/puzzle.ts'
import { motifName } from '../stats/records.ts'

// Everything here only reshapes the backend profile (Stockfish analysis); no own evaluation.

export type PhaseId = keyof PlayerProfile['phases']
export type Point = PlayerProfile['accuracyHistory'][number]

export const PHASE_NAMES: Record<PhaseId, string> = {
  opening: 'Eröffnung',
  middlegame: 'Mittelspiel',
  endgame: 'Endspiel',
}

/** Words for an accuracy value (rough bands for club players). */
export function accuracyGrade(accuracy: number): string {
  if (accuracy >= 85) return 'Meisterlich'
  if (accuracy >= 75) return 'Stark'
  if (accuracy >= 65) return 'Solide'
  if (accuracy >= 50) return 'Ausbaufähig'
  return 'Wackelig'
}

const avg = (xs: readonly number[]) =>
  xs.length === 0 ? null : xs.reduce((a, b) => a + b, 0) / xs.length

/** Moving average over `window` games (shorter at the start). */
export function movingAverage(values: readonly number[], window = 5): number[] {
  return values.map((_, i) => avg(values.slice(Math.max(0, i - window + 1), i + 1))!)
}

/**
 * Least-squares line through the values (x = game index). `per10` is the change
 * over ten games in accuracy points.
 */
export function linearTrend(
  values: readonly number[],
): { slope: number; intercept: number; per10: number } | null {
  const n = values.length
  if (n < 3) return null
  const mx = (n - 1) / 2
  const my = values.reduce((a, b) => a + b, 0) / n
  let num = 0
  let den = 0
  values.forEach((v, i) => {
    num += (i - mx) * (v - my)
    den += (i - mx) ** 2
  })
  const slope = num / den
  return { slope, intercept: my - slope * mx, per10: slope * 10 }
}

/** Quality band of one game's accuracy, for the colour of its bar. */
export function accuracyBand(accuracy: number): 'good' | 'ok' | 'weak' {
  return accuracy >= 75 ? 'good' : accuracy >= 50 ? 'ok' : 'weak'
}

export interface AccuracySplit {
  label: string
  accuracy: number
  games: number
}

const TIME_CLASS_NAMES = { bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapid', daily: 'Täglich' }

/** Average accuracy as White / Black and per time class (only splits with games). */
export function accuracySplits(history: readonly Point[]): AccuracySplit[] {
  const groups: [string, Point[]][] = [
    ['Als Weiß', history.filter((p) => p.color === 'white')],
    ['Als Schwarz', history.filter((p) => p.color === 'black')],
    ...(Object.keys(TIME_CLASS_NAMES) as (keyof typeof TIME_CLASS_NAMES)[]).map(
      (tc) =>
        [TIME_CLASS_NAMES[tc], history.filter((p) => p.timeClass === tc)] as [string, Point[]],
    ),
  ]
  return groups
    .filter(([, points]) => points.length > 0)
    .map(([label, points]) => ({
      label,
      accuracy: avg(points.map((p) => p.accuracy))!,
      games: points.length,
    }))
}

/** Best and worst analysed game. */
export function extremes(history: readonly Point[]): { best: Point; worst: Point } | null {
  if (history.length === 0) return null
  const sorted = [...history].sort((a, b) => a.accuracy - b.accuracy)
  return { best: sorted.at(-1)!, worst: sorted[0] }
}

/** Last `n` games against the `n` before (n shrinks for short histories). */
export function accuracyTrend(
  history: readonly Point[],
  n = 10,
): { recent: number; before: number; change: number; size: number } | null {
  if (history.length < 4) return null
  const size = Math.min(n, Math.floor(history.length / 2))
  const values = history.map((p) => p.accuracy)
  const recent = avg(values.slice(-size))!
  const before = avg(values.slice(-2 * size, -size))!
  return { recent, before, change: recent - before, size }
}

export interface PhaseRow {
  phase: PhaseId
  moves: number
  /** Per 10 own moves. */
  inaccuracies: number
  mistakes: number
  blunders: number
  errors: number
  winLoss: number | null
}

export function phaseRows(profile: PlayerProfile): PhaseRow[] {
  return (Object.keys(PHASE_NAMES) as PhaseId[]).map((phase) => {
    const s = profile.phases[phase]
    const per10 = (n: number) => (s.moves ? (n / s.moves) * 10 : 0)
    return {
      phase,
      moves: s.moves,
      inaccuracies: per10(s.inaccuracies),
      mistakes: per10(s.mistakes),
      blunders: per10(s.blunders),
      errors: per10(s.inaccuracies + s.mistakes + s.blunders),
      winLoss: s.averageWinPercentLoss,
    }
  })
}

/** Phase that costs the most winning chances per move (falls back to errors per move). */
export function weakestPhase(rows: readonly PhaseRow[]): PhaseRow | null {
  const played = rows.filter((r) => r.moves > 0)
  if (played.length === 0) return null
  return [...played].sort((a, b) => (b.winLoss ?? 0) - (a.winLoss ?? 0) || b.errors - a.errors)[0]
}

const PHASE_TIPS: Record<PhaseId, string> = {
  opening:
    'Spiel die ersten Züge nach Prinzipien: Zentrum, Figuren raus, früh rochieren – und keine Figur zweimal ziehen.',
  middlegame:
    'Vor jedem Zug drei Fragen: Was droht der Gegner? Welche Figur hängt? Gibt es Schach, Schlagen, Drohung für mich?',
  endgame:
    'Im Endspiel gehört der König nach vorn, Freibauern laufen – und jedes Tempo zählt. Lieber einmal mehr rechnen.',
}
export const phaseTip = (phase: PhaseId) => PHASE_TIPS[phase]

const MOTIF_TIPS: Record<string, string> = {
  fork: 'Eine Figur greift zwei an. Achte auf Springer, die Felder mit König und Dame zugleich treffen.',
  pin: 'Eine Figur kann nicht weg, weil dahinter etwas Wertvolleres steht. Läufer und Türme auf Linien zum König prüfen.',
  skewer:
    'Wie die Fesselung, nur umgekehrt: die wertvolle Figur steht vorn, muss weichen, dahinter fällt etwas.',
  hangingPiece: 'Ungedeckte Figuren. Vor jedem Zug: Was steht bei mir und beim Gegner ungeschützt?',
  mate: 'Mattbilder erkennen: zuerst alle Schachs ansehen, auch die, die etwas opfern.',
  mateIn1: 'Vor jedem Zug alle Schachgebote durchgehen – manchmal ist eines schon Matt.',
  mateIn2: 'Zwei Züge tief: Schach, der König hat nur ein Feld, dann das Matt.',
  mateIn3: 'Erzwungene Folgen mit Schachs rechnen, bis der König keine Felder mehr hat.',
  backRankMate:
    'Der König hinter seinen Bauern hat kein Luftloch. Turm oder Dame auf der Grundreihe setzen matt.',
  discoveredAttack:
    'Eine Figur zieht weg und gibt die Linie für eine andere frei – zwei Drohungen auf einmal.',
  doubleCheck: 'Zwei Figuren geben Schach, der König muss ziehen. Sehr stark, auch mit Opfer.',
  trappedPiece:
    'Figuren ohne Rückzugsfelder lassen sich einfangen. Vor allem Läufer und Damen am Rand.',
  deflection: 'Den Verteidiger weglocken, dann fällt, was er gedeckt hat.',
  attraction: 'Den König oder eine Figur auf ein schlechtes Feld ziehen, oft mit einem Opfer.',
  sacrifice: 'Material geben für Angriff oder Matt. Nur wenn die Folge erzwungen ist.',
  promotion: 'Freibauern kurz vor der Umwandlung haben Vorrang – unterstützen oder aufhalten.',
  enPassant:
    'Ein Bauer, der zwei Felder vorzieht, kann im nächsten Zug en passant geschlagen werden.',
  intermezzo:
    'Vor dem erwarteten Zurückschlagen erst ein stärkerer Zwischenzug, meist mit Schach oder Drohung.',
  quietMove: 'Ein ruhiger Zug ohne Schach oder Schlagen, der eine unparierbare Drohung aufbaut.',
  xRayAttack: 'Eine Figur wirkt durch eine andere hindurch auf das Feld dahinter.',
  capturingDefender: 'Erst den Verteidiger schlagen, dann die ungedeckte Figur.',
  defensiveMove:
    'Manchmal ist der beste Zug eine Verteidigung – erst die Drohung des Gegners sehen.',
  exposedKing: 'Ein König ohne Bauernschutz ist ein Ziel: Linien öffnen, Figuren heranführen.',
  kingsideAttack:
    'Angriff auf den rochierten König: Figuren heranführen, Bauernsturm, Opfer auf h7/h2.',
}
export const motifTip = (motif: string) =>
  MOTIF_TIPS[motif] ?? `Puzzles zum Motiv „${motifName(motif)}“ schärfen den Blick dafür.`

export interface MotifRow {
  motif: string
  name: string
  missed: number
  /** Share of all missed motifs, 0..1. */
  share: number
}

export function motifRows(profile: PlayerProfile, limit = 6): MotifRow[] {
  const total = profile.motifs.reduce((sum, m) => sum + m.missed, 0)
  return [...profile.motifs]
    .sort((a, b) => b.missed - a.missed)
    .slice(0, limit)
    .map((m) => ({
      motif: m.motif,
      name: motifName(m.motif),
      missed: m.missed,
      share: total ? m.missed / total : 0,
    }))
}

export interface TimeTroubleSummary {
  /** Error rate in percent with little time left, and otherwise. */
  trouble: number
  otherwise: number
  /** Share of own moves played in time trouble, percent. */
  shareOfMoves: number
  lostOnTime: number
  verdict: 'worse' | 'same' | 'better' | 'none'
}

export function timeTroubleSummary(profile: PlayerProfile): TimeTroubleSummary {
  const t = profile.timeTrouble
  const rate = (e: number, m: number) => (m ? (e / m) * 100 : 0)
  const trouble = rate(t.errors, t.moves)
  const otherwise = rate(t.errorsOtherwise, t.movesOtherwise)
  const all = t.moves + t.movesOtherwise
  return {
    trouble,
    otherwise,
    shareOfMoves: all ? (t.moves / all) * 100 : 0,
    lostOnTime: t.gamesLostOnTime,
    verdict:
      t.moves < 5
        ? 'none'
        : trouble > otherwise * 1.3 + 2
          ? 'worse'
          : trouble < otherwise * 0.7
            ? 'better'
            : 'same',
  }
}

export interface OpeningRow {
  name: string
  color: 'white' | 'black'
  games: number
  wins: number
  draws: number
  losses: number
  /** Points per game in percent (win 1, draw ½). */
  score: number
  accuracy: number | null
}

/**
 * Openings grouped by family and colour (the backend counts every variation on
 * its own), with at least `min` games, best first by score.
 */
export function openingRows(profile: PlayerProfile, min = 2): OpeningRow[] {
  const groups = new Map<string, OpeningRow & { accSum: number; accGames: number }>()
  for (const o of profile.openings) {
    const name = openingDetail(o.opening.name).family || o.opening.name || 'Unbekannt'
    const key = `${name}|${o.color}`
    const g = groups.get(key) ?? {
      name,
      color: o.color,
      games: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      score: 0,
      accuracy: null,
      accSum: 0,
      accGames: 0,
    }
    g.games += o.games
    g.wins += o.wins
    g.draws += o.draws
    g.losses += o.losses
    if (o.averageAccuracy != null) {
      g.accSum += o.averageAccuracy * o.games
      g.accGames += o.games
    }
    groups.set(key, g)
  }
  return [...groups.values()]
    .filter((g) => g.games >= min)
    .map(({ accSum, accGames, ...g }) => ({
      ...g,
      score: ((g.wins + g.draws / 2) / g.games) * 100,
      accuracy: accGames ? accSum / accGames : null,
    }))
    .sort((a, b) => b.score - a.score || b.games - a.games)
}

export interface Focus {
  id: string
  title: string
  reason: string
  tip: string
  action: { label: string; start: PuzzleStart }
}

const PHASE_THEME: Record<PhaseId, string> = {
  opening: 'opening',
  middlegame: 'middlegame',
  endgame: 'endgame',
}

/** Up to three concrete things to work on, most important first. */
export function focusList(profile: PlayerProfile): Focus[] {
  const out: Focus[] = []
  const [motif] = motifRows(profile, 1)
  if (motif && motif.missed >= 2)
    out.push({
      id: 'motif',
      title: `${motif.name} sehen lernen`,
      reason: `${motif.missed}× hast du ${motif.name === 'Checkmate' ? 'ein Checkmate' : `das Motiv „${motif.name}“`} übersehen – ${Math.round(motif.share * 100)} % aller verpassten Taktiken.`,
      tip: motifTip(motif.motif),
      action: { label: `${motif.name} üben`, start: { source: 'lichess', theme: motif.motif } },
    })

  const weak = weakestPhase(phaseRows(profile))
  if (weak)
    out.push({
      id: 'phase',
      title: `${PHASE_NAMES[weak.phase]} verbessern`,
      reason: `Hier passieren dir ${weak.errors.toFixed(1).replace('.', ',')} Fehler pro 10 Züge${
        weak.winLoss != null
          ? `, jeder Zug kostet im Schnitt ${weak.winLoss.toFixed(1).replace('.', ',')} % Gewinnchance`
          : ''
      }.`,
      tip: phaseTip(weak.phase),
      action: {
        label: `${PHASE_NAMES[weak.phase]}-Puzzles`,
        start: { source: 'lichess', theme: PHASE_THEME[weak.phase] },
      },
    })

  const time = timeTroubleSummary(profile)
  const blunders = Object.values(profile.phases).reduce((s, p) => s + p.blunders, 0)
  if (time.verdict === 'worse')
    out.push({
      id: 'time',
      title: 'Uhr besser einteilen',
      reason: `In Zeitnot sind ${Math.round(time.trouble)} % deiner Züge Fehler, sonst nur ${Math.round(time.otherwise)} %.`,
      tip: 'In der Eröffnung zügig spielen, Zeit für die kritischen Momente aufheben. Ab 30 Sekunden: einfache, sichere Züge.',
      action: { label: 'Eigene Fehler üben', start: { source: 'own-game' } },
    })
  else if (blunders > 0)
    out.push({
      id: 'blunders',
      title: 'Blunder vermeiden',
      reason: `${blunders} Blunder in ${profile.gamesAnalyzed} analysierten Partien – jeder kippt eine Partie fast allein.`,
      tip: 'Vor dem Loslassen der Figur: Hängt danach etwas? Gibt es ein Schach oder Schlagen für den Gegner?',
      action: { label: 'Eigene Fehler üben', start: { source: 'own-game' } },
    })
  return out.slice(0, 3)
}
