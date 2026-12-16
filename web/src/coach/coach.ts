/**
 * The coach opponent on the free board: how strong it plays and what it says.
 * Moves and evaluations always come from Stockfish (backend); this file only
 * decides how often the coach plays the engine's best move and words the facts.
 */
import type { Mistake } from '../analysis/classification.ts'

export const ELO_MIN = 100
/** Top of the slider: Stockfish without strength limit (backend MAX_ELO). */
export const ELO_MAX = 3200

/** Chess.com-like strength names for the Elo slider. */
const LEVELS: [maxElo: number, label: string][] = [
  [499, 'Anfänger'],
  [899, 'Einsteiger'],
  [1299, 'Mittelstufe'],
  [1699, 'Fortgeschritten'],
  [1999, 'Clubspieler'],
  [2299, 'Experte'],
  [2599, 'Meister'],
  [ELO_MAX - 1, 'Großmeister'],
  [Infinity, 'Volle Stärke'],
]

/** Coach strength when no rating is known yet. */
export const COACH_DEFAULT_ELO = 400

/**
 * The coach plays a little stronger than you: your current Chess.com rating plus
 * 100, rounded to 50, between 100 and 3000. Without a rating: COACH_DEFAULT_ELO.
 */
export function coachEloFor(rating: number | null | undefined): number {
  if (!rating) return COACH_DEFAULT_ELO
  return Math.min(3000, Math.max(100, Math.round((rating + 100) / 50) * 50))
}

export const strengthLabel = (elo: number) => LEVELS.find(([max]) => elo <= max)![1]

/**
 * Chance to play Stockfish's best move; otherwise the coach plays a random legal move.
 * A stopgap until the backend offers a bot with real strength limits (Stockfish
 * UCI_Elo / Maia), see the proposal for Leo.
 */
/**
 * Win chance the mover gave away, in percentage points (White's winPercent before
 * and after the move). Thresholds as Chess.com (5 / 10 / 20, see moveQuality.ts).
 */
export function classifyMove(
  before: number,
  after: number,
  mover: 'white' | 'black',
): Mistake | null {
  const loss = Math.max(0, mover === 'white' ? before - after : after - before)
  if (loss >= 20) return 'blunder'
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
    'Blunder des Monats. Glückwunsch, ehrlich verdient.',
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
  /** First line in the chat (the bot's own or the coach's), then who starts. */
  greet: (line: string, color: 'white' | 'black') =>
    `${line} Du hast ${color === 'white' ? 'Weiß, fang an' : 'Schwarz, ich fang an'}.`,
  /** The coach's own first line: it plays a bit stronger than you. */
  coachHello: (elo: number, rating: number | null, random?: Random) =>
    rating
      ? pick(
          [
            `Du stehst bei ${rating}, ich spiele mit ${elo}. Ein bisschen besser als du, so lernt man.`,
            `${rating} Elo, nicht schlecht. Ich nehm ${elo}, damit es wehtut, aber nicht zu sehr.`,
          ],
          random,
        )
      : `Ich kenne deine Wertung noch nicht, also spiele ich mit ${elo}. Wenn du hängst: Tipp drücken.`,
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
        blunder: `${san} ist ein Blunder, ${bestSan} hätte gehalten.`,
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
        'Checkmate. Okay, du hast gewonnen. Ich hab dich gewinnen lassen. Vielleicht.',
        'Checkmate! Respekt, das hab ich nicht kommen sehen. 🎉',
      ],
      random,
    ),
  loss: (random?: Random) =>
    pick(
      [
        'Checkmate. War schön mit dir. Für mich jedenfalls. Revanche?',
        'Checkmate! Keine Sorge, ich erzähl es niemandem. Fast niemandem.',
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
