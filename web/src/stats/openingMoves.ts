import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js'

// Explains opening moves in plain German from facts chess.js gives us (what moved,
// what it attacks, what it pins). No evaluations: those come only from the engine.

const PIECE: Record<PieceSymbol, string> = {
  p: 'Bauer',
  n: 'Springer',
  b: 'Läufer',
  r: 'Turm',
  q: 'Dame',
  k: 'König',
}
const ACC: Record<PieceSymbol, string> = {
  p: 'den Bauern',
  n: 'den Springer',
  b: 'den Läufer',
  r: 'den Turm',
  q: 'die Dame',
  k: 'den König',
}
const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }
const CENTER: Square[] = ['d4', 'e4', 'd5', 'e5']
const SIDE: Record<Color, string> = { w: 'Weiß', b: 'Schwarz' }

const HOME: Partial<Record<PieceSymbol, Record<Color, Square[]>>> = {
  n: { w: ['b1', 'g1'], b: ['b8', 'g8'] },
  b: { w: ['c1', 'f1'], b: ['c8', 'f8'] },
}

/** Squares the piece on `square` attacks (chess.js `attackers`, asked the other way round). */
function attacksFrom(chess: Chess, square: Square, color: Color): Square[] {
  const all: Square[] = []
  for (const file of 'abcdefgh')
    for (const rank of '12345678') {
      const target = `${file}${rank}` as Square
      if (target !== square && chess.attackers(target, color).includes(square)) all.push(target)
    }
  return all
}

const DIRS: Record<'b' | 'r' | 'q', [number, number][]> = {
  b: [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ],
  r: [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ],
  q: [],
}
DIRS.q = [...DIRS.b, ...DIRS.r]

/** A pin by the slider on `square`: first enemy piece on a line, behind it the king or queen. */
function pinFrom(chess: Chess, square: Square, color: Color): string | null {
  const piece = chess.get(square)
  if (!piece || !(piece.type in DIRS)) return null
  for (const [df, dr] of DIRS[piece.type as 'b' | 'r' | 'q']) {
    let f = square.charCodeAt(0) - 97
    let r = Number(square[1]) - 1
    const hits: { sq: Square; type: PieceSymbol; color: Color }[] = []
    for (;;) {
      f += df
      r += dr
      if (f < 0 || f > 7 || r < 0 || r > 7) break
      const sq = `${String.fromCharCode(97 + f)}${r + 1}` as Square
      const there = chess.get(sq)
      if (!there) continue
      hits.push({ sq, ...there })
      if (hits.length === 2) break
    }
    const [front, back] = hits
    if (
      front &&
      back &&
      front.color !== color &&
      back.color !== color &&
      (back.type === 'k' || back.type === 'q') &&
      VALUE[front.type] < VALUE[back.type]
    )
      return `fesselt ${ACC[front.type]} auf ${front.sq} an ${back.type === 'k' ? 'den König' : 'die Dame'}`
  }
  return null
}

/**
 * One or two sentences on why `san` is played in the position `fen`.
 * `previous` is the move before (to spot recaptures).
 */
export function explainOpeningMove(fen: string, san: string, previous?: Move): string {
  const chess = new Chess(fen)
  const move = chess.move(san)
  const who = SIDE[move.color]
  const name = PIECE[move.piece]
  const parts: string[] = []

  if (move.isKingsideCastle() || move.isQueensideCastle()) {
    parts.push(
      `${who} rochiert ${move.isKingsideCastle() ? 'kurz' : 'lang'}: der König steht sicher, der Turm kommt ins Spiel.`,
    )
  } else if (move.captured) {
    const recapture = previous?.captured && previous.to === move.to
    parts.push(
      `${who} ${recapture ? 'schlägt zurück' : 'schlägt'} ${ACC[move.captured]} auf ${move.to}${
        recapture ? ' und stellt das Material wieder her' : ''
      }.`,
    )
  } else if (move.piece === 'p') {
    const file = move.to[0]
    if (CENTER.includes(move.to))
      parts.push(`${who} besetzt mit dem Bauern das Zentrum (${move.to}).`)
    else if ('cf'.includes(file) && '45'.includes(move.to[1]))
      parts.push(
        `${who} kämpft vom Rand her um das Zentrum: der Bauer auf ${move.to} greift die Mitte an.`,
      )
    else if (move.to === 'g3' || move.to === 'b3' || move.to === 'g6' || move.to === 'b6')
      parts.push(`${who} bereitet ein Fianchetto vor: der Läufer soll auf die lange Diagonale.`)
    else if (move.to === 'c3' || move.to === 'c6')
      parts.push(`${who} stützt mit c-Bauern das Zentrum und macht Platz für die Dame.`)
    else if (move.to === 'e3' || move.to === 'e6' || move.to === 'd3' || move.to === 'd6')
      parts.push(`${who} baut ein festes Zentrum und öffnet dem Läufer den Weg.`)
    else if (move.to === 'h3' || move.to === 'h6' || move.to === 'a3' || move.to === 'a6')
      parts.push(
        `${who} nimmt dem Gegner ein Feld (${move.to === 'h3' || move.to === 'h6' ? 'g4/g5' : 'b4/b5'}) und schafft dem König Luft.`,
      )
    else parts.push(`${who} zieht den Bauern nach ${move.to}.`)
  } else if (HOME[move.piece]?.[move.color].includes(move.from)) {
    const fianchetto = move.piece === 'b' && ['g2', 'b2', 'g7', 'b7'].includes(move.to)
    parts.push(
      fianchetto
        ? `${who} stellt den Läufer ins Fianchetto: von ${move.to} zielt er über die ganze lange Diagonale.`
        : `${who} entwickelt ${ACC[move.piece]} nach ${move.to}.`,
    )
  } else if (move.piece === 'q') {
    parts.push(
      `${who} bringt die Dame nach ${move.to}. Früh draußen ist sie ein Ziel – nur mit Grund.`,
    )
  } else {
    parts.push(`${who} zieht ${ACC[move.piece]} nach ${move.to}.`)
  }

  // What the move does on the board afterwards.
  if (chess.inCheck()) parts.push('Dabei gibt es Schach.')
  const pin = move.piece === 'p' || move.piece === 'k' ? null : pinFrom(chess, move.to, move.color)
  if (pin) parts.push(`Der ${name} ${pin}.`)
  else {
    const targets = attacksFrom(chess, move.to, move.color)
    const attacked = targets
      .map((sq) => ({ sq, piece: chess.get(sq) }))
      .filter(
        (t) =>
          t.piece &&
          t.piece.color !== move.color &&
          t.piece.type !== 'k' &&
          (VALUE[t.piece.type] > VALUE[move.piece] ||
            chess.attackers(t.sq, t.piece.color).length === 0),
      )
    if (attacked.length && attacked[0].piece)
      parts.push(`Der ${name} greift ${ACC[attacked[0].piece.type]} auf ${attacked[0].sq} an.`)
    else if (move.piece !== 'k' && !move.isKingsideCastle() && !move.isQueensideCastle()) {
      const center = targets.filter((sq) => CENTER.includes(sq))
      if (center.length && move.piece !== 'p')
        parts.push(
          `Er kontrolliert ${center.length === 1 ? 'das Zentrumsfeld' : 'die Zentrumsfelder'} ${center.join(' und ')}.`,
        )
    }
  }
  return parts.join(' ')
}

/**
 * The idea of `san` in `fen` without giving the move away (no target square):
 * what kind of move the theory wants here. For hints after a wrong try.
 */
export function openingMoveIdea(fen: string, san: string, previous?: Move): string {
  const chess = new Chess(fen)
  const move = chess.move(san)
  let idea: string
  if (move.isKingsideCastle() || move.isQueensideCastle())
    idea = 'Die Theorie bringt hier den König in Sicherheit und den Turm ins Spiel.'
  else if (move.captured)
    idea =
      previous?.captured && previous.to === move.to
        ? 'Gesucht ist das Zurückschlagen: Stell das Material wieder her.'
        : `Hier wird geschlagen – ${ACC[move.captured]} kann genommen werden.`
  else if (move.piece === 'p') {
    if (CENTER.includes(move.to)) idea = 'Gesucht ist ein Bauernzug, der das Zentrum besetzt.'
    else if ('cf'.includes(move.to[0]) && '45'.includes(move.to[1]))
      idea = 'Gesucht ist ein Flankenbauer, der das Zentrum von der Seite angreift.'
    else if (['g3', 'b3', 'g6', 'b6'].includes(move.to))
      idea = 'Gesucht ist ein kleiner Bauernzug, der einem Läufer die lange Diagonale öffnet.'
    else idea = 'Gesucht ist ein ruhiger Bauernzug, der die Stellung festigt.'
  } else if (HOME[move.piece]?.[move.color].includes(move.from))
    idea = `Gesucht ist ein Entwicklungszug: ${ACC[move.piece]} ins Spiel bringen.`
  else
    idea = `Gesucht ist ein Zug mit ${move.piece === 'q' ? 'der Dame' : ACC[move.piece].replace('den', 'dem')}.`

  const extra: string[] = []
  if (chess.inCheck()) extra.push('mit Schach')
  else if (move.piece !== 'p' && move.piece !== 'k' && pinFrom(chess, move.to, move.color))
    extra.push('mit einer Fesselung')
  else if (
    attacksFrom(chess, move.to, move.color).some((sq) => {
      const t = chess.get(sq)
      return t && t.color !== move.color && t.type !== 'k' && VALUE[t.type] > VALUE[move.piece]
    })
  )
    extra.push('mit einem Angriff auf eine wertvollere Figur')
  return extra.length ? `${idea.slice(0, -1)} – ${extra.join(', ')}.` : idea
}
