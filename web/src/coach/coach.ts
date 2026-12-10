/**
 * The coach opponent on the free board: how strong it plays and what it says.
 * Moves and evaluations always come from Stockfish (backend); this file only
 * decides how often the coach plays the engine's best move and words the facts.
 */
import type { Mistake } from '../analysis/classification.ts'

export const ELO_MIN = 100
export const ELO_MAX = 3000

/** Chess.com-like strength names for the Elo slider. */
const LEVELS: [maxElo: number, label: string][] = [
  [499, 'Anfänger'],
  [899, 'Einsteiger'],
  [1299, 'Mittelstufe'],
  [1699, 'Fortgeschritten'],
  [1999, 'Clubspieler'],
  [2299, 'Experte'],
  [2599, 'Meister'],
  [Infinity, 'Großmeister'],
]

export const strengthLabel = (elo: number) => LEVELS.find(([max]) => elo <= max)![1]

/**
 * Chance to play Stockfish's best move; otherwise the coach plays a random legal move.
 * A stopgap until the backend offers a bot with real strength limits (Stockfish
 * UCI_Elo / Maia), see the proposal for Leo.
 */
const BEST_MOVE_CHANCE: [elo: number, chance: number][] = [
  [100, 0.1],
  [400, 0.3],
  [800, 0.5],
  [1200, 0.7],
  [1600, 0.85],
  [2000, 0.95],
  [2400, 1],
]

export function bestMoveChance(elo: number): number {
  const points = BEST_MOVE_CHANCE
  if (elo <= points[0][0]) return points[0][1]
  for (let i = 1; i < points.length; i++) {
    const [e1, c1] = points[i]
    if (elo <= e1) {
      const [e0, c0] = points[i - 1]
      return c0 + ((c1 - c0) * (elo - e0)) / (e1 - e0)
    }
  }
  return 1
}

/** The coach's move in UCI: the engine's best move or, by chance, another legal one. */
export function pickBotMove(
  legal: readonly string[],
  best: string | null,
  elo: number,
  random: () => number = Math.random,
): string {
  if (best && legal.includes(best) && random() < bestMoveChance(elo)) return best
  const others = legal.filter((m) => m !== best)
  const pool = others.length > 0 ? others : legal
  return pool[Math.floor(random() * pool.length)]
}

/**
 * Win chance the mover gave away, in percentage points (White's winPercent before
 * and after the move). Thresholds as in docs/analysis-notes.md (5 / 10 / 15).
 */
export function classifyMove(
  before: number,
  after: number,
  mover: 'white' | 'black',
): Mistake | null {
  const loss = Math.max(0, mover === 'white' ? before - after : after - before)
  if (loss >= 15) return 'blunder'
  if (loss >= 10) return 'mistake'
  if (loss >= 5) return 'inaccuracy'
  return null
}

const PIECE_NAMES: Record<string, string> = {
  p: 'Bauern',
  n: 'Springer',
  b: 'Läufer',
  r: 'Turm',
  q: 'Dame',
  k: 'König',
}

/** One of several phrasings, so the coach does not sound like a broken record. */
export const pick = (options: readonly string[], random: () => number = Math.random) =>
  options[Math.floor(random() * options.length) % options.length]

/** Cheeky one-liners after your own mistakes, by severity. Friendly roasting only. */
export const ROASTS: Record<Mistake, readonly string[]> = {
  inaccuracy: [
    'Hm. Nicht falsch, aber auch nicht richtig.',
    'Ganz okay. So okay wie lauwarmer Kaffee.',
    'Kann man spielen. Muss man aber nicht.',
    'Da war mehr drin. Viel mehr. Ich sag ja nur.',
    'Mutig. Falsch, aber mutig.',
  ],
  mistake: [
    'Uff. Hast du gerade mit geschlossenen Augen gezogen?',
    'Interessant. Stockfish hat kurz geweint.',
    'Okay, das war ein Fehler. Ich bin nicht sauer, nur enttäuscht.',
    'Ich hab schon Tauben besser Schach spielen sehen. Und die werfen die Figuren um.',
    'Das war ein Geschenk. Danke, wär aber nicht nötig gewesen.',
  ],
  blunder: [
    'Oh nein. Oh nein, nein, nein.',
    'Wow. Das war so schlecht, dass ich kurz dachte, ich bin dran.',
    'Weltklasse! Also für mich. Für dich eher nicht.',
    'Hast du das Brett gerade verkehrt herum angeschaut?',
    'Das Video davon würd ich nicht hochladen.',
    'Patzer des Monats. Glückwunsch, ehrlich verdient.',
  ],
}

type Random = () => number

export const coachSays = {
  /** During the game: only a roast, the better move waits for the review. */
  roast: (kind: Mistake, random?: Random) => pick(ROASTS[kind], random),
  smallTalk: (random?: Random) =>
    pick(
      [
        'Schönes Wetter heute, oder? Nicht für deine Stellung.',
        'Ich hab übrigens noch nie verloren. Gut, ich bin auch erst seit gestern hier.',
        'Nimm dir Zeit. Ich hab sowieso nichts anderes vor.',
        'Weißt du, was Magnus jetzt spielen würde? Ich auch nicht.',
        'Du schwitzt. Ich kann das hören.',
        'Kaffee? Tee? Ein besserer Zug?',
        'Ich mag dich. Deswegen mach ich es kurz und schmerzlos.',
        'Interessante Stellung. Also für Zuschauer.',
        'Keine Sorge, ich verrat dir erst nach der Partie, was du alles falsch gemacht hast.',
      ],
      random,
    ),
  reviewLoading: 'Okay, Partie vorbei. Gib mir kurz, ich schau mir deine Fehler genau an.',
  greet: (elo: number, color: 'white' | 'black', random?: Random) =>
    `${pick(
      [
        `Na, bereit für eine Lektion? Ich spiele heute mit etwa ${elo} Elo, ${strengthLabel(elo)}.`,
        `Servus! ${elo} Elo, ${strengthLabel(elo)}. Reicht trotzdem locker gegen dich.`,
        `Ah, frisches Opfer. Ich bin heute auf ${elo} Elo eingestellt, ${strengthLabel(elo)}.`,
      ],
      random,
    )} Du hast ${color === 'white' ? 'Weiß, fang an' : 'Schwarz, ich fang an'}. Wenn du hängst: Tipp drücken, ich lach auch nur ein bisschen.`,
  best: (san: string, random?: Random) =>
    pick(
      [
        `${san}! Okay, wer hat dir das verraten?`,
        `${san}. Genau das hätte Stockfish gespielt. Verdächtig.`,
        `Stark, ${san} ist der beste Zug. Ich bin beeindruckt. Ein bisschen.`,
        `${san}, sauber. Siehst du, du kannst es ja, wenn du willst.`,
        `${san}, bester Zug. Schreib dir das auf, das passiert nicht oft.`,
      ],
      random,
    ),
  good: (random?: Random) =>
    pick(
      ['Solide.', 'Passt.', 'Kann man machen.', 'Okay, okay.', 'Nicht schlecht, Herr Specht.'],
      random,
    ),
  mistake: (kind: Mistake, san: string, bestSan: string, random?: Random) =>
    `${pick(ROASTS[kind], random)} ${
      {
        inaccuracy: `${san} ist ungenau, besser war ${bestSan}.`,
        mistake: `${san} ist ein Fehler, ${bestSan} war stärker.`,
        blunder: `${san} ist ein Patzer, ${bestSan} hätte gehalten.`,
      }[kind]
    }`,
  botMove: (san: string, random?: Random) =>
    pick(
      [
        `Ich spiele ${san}.`,
        `${san}. Du bist dran.`,
        `${san}. Viel Glück damit.`,
        `${san}. Na, was machst du jetzt?`,
      ],
      random,
    ),
  hintPiece: (piece: string, square: string, random?: Random) =>
    `${pick(['Na gut, ich helf dir.', 'Schon wieder ratlos?', 'Okay, kleiner Schubs.'], random)} Schau dir mal deinen ${
      PIECE_NAMES[piece] ?? 'Stein'
    } auf ${square} an.`,
  hintMove: (san: string, random?: Random) =>
    pick(
      [
        `${san}. Bitte, gern geschehen.`,
        `Spiel ${san}. Ich sag es keinem.`,
        `Am stärksten ist ${san}. Jetzt du.`,
      ],
      random,
    ),
  takeBack: (random?: Random) =>
    pick(
      [
        'Zurücknehmen, klar. Im echten Turnier geht das übrigens nicht.',
        'Okay, wir tun so, als wär das nie passiert.',
        'Na gut, zweite Chance. Nutz sie.',
      ],
      random,
    ),
  win: (random?: Random) =>
    pick(
      [
        'Matt. Okay, du hast gewonnen. Ich hab dich gewinnen lassen. Vielleicht.',
        'Schachmatt! Respekt, das hab ich nicht kommen sehen. 🎉',
      ],
      random,
    ),
  loss: (random?: Random) =>
    pick(
      [
        'Schachmatt. War schön mit dir. Für mich jedenfalls. Revanche?',
        'Matt! Keine Sorge, ich erzähl es niemandem. Fast niemandem.',
      ],
      random,
    ),
  draw: (random?: Random) =>
    pick(
      [
        'Remis. Langweilig, aber gerecht.',
        'Unentschieden. Wir sind beide Gewinner. Ich ein bisschen mehr.',
      ],
      random,
    ),
  resign: (random?: Random) =>
    pick(
      [
        'Aufgegeben? Verständlich, ehrlich.',
        'Die weiße Fahne. Klug, das wär eh nichts mehr geworden.',
      ],
      random,
    ),
}
