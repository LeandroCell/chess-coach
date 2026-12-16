import { describe, expect, it } from 'vitest'
import {
  evalWords,
  explainGoodMove,
  explainMistake,
  LESSONS,
  lessonFor,
  materialWords,
  recurringLessons,
} from './explain.ts'
import { sentences, toSpeech } from './speech.ts'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
// After 1.Nf3 d5: White's 2.e4? loses a pawn to dxe4.
const AFTER_NF3_D5 = 'rnbqkbnr/ppp1pppp/8/3p4/8/5N2/PPPPPPPP/RNBQKB1R w KQkq - 0 2'

describe('explainMistake', () => {
  it('names the capture that refutes the move and the better move', () => {
    const text = explainMistake({
      fenBefore: AFTER_NF3_D5,
      mover: 'white',
      played: 'e4',
      playedLine: ['dxe4', 'Ng5', 'Nf6'],
      best: 'd4',
      bestLine: ['e6', 'c4'],
      evalPlayed: { cp: -110 },
      evalBest: { cp: 30 },
    })
    expect(text).toBe(
      'Das kostet einen Bauern: 2…dxe4. d4 hält die Stellung im Gleichgewicht: 2.d4 e6 3.c4.',
    )
  })

  it('speaks about the other side and uses the chosen notation', () => {
    const text = explainMistake({
      fenBefore: AFTER_NF3_D5,
      mover: 'white',
      played: 'e4',
      playedLine: ['dxe4'],
      best: 'Nc3',
      bestLine: ['Nf6'],
      evalPlayed: { cp: -110 },
      evalBest: { cp: 30 },
      own: false,
      format: (san) => san.replace('N', 'S'),
    })
    expect(text).toBe('Das kostet einen Bauern: 2…dxe4. Sc3 bringt den Springer ins Spiel.')
  })

  it('explains a missed mate', () => {
    // Scholar's mate position: Qxf7# is mate, White played something else.
    const fen = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4'
    const text = explainMistake({
      fenBefore: fen,
      mover: 'white',
      played: 'Qe2',
      playedLine: ['Bc5'],
      best: 'Qxf7#',
      bestLine: [],
      evalPlayed: { cp: 20 },
      evalBest: { mate: 0 },
    })
    expect(text).toBe('Damit verpasst du ein Matt. Qxf7# wäre sofort Checkmate gewesen.')
  })

  it('names a hanging queen and what was taken for it', () => {
    // 1.e4 e5 2.Qh5 Nc6: 3.Qxe5+?? Nxe5 wins the queen for a pawn.
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR w KQkq - 2 3'
    const text = explainMistake({
      fenBefore: fen,
      mover: 'white',
      played: 'Qxe5+',
      playedLine: ['Nxe5'],
      best: 'Bc4',
      bestLine: ['g6'],
      evalPlayed: { cp: -820 },
      evalBest: { cp: 20 },
    })
    expect(text).toContain('Qxe5+ nimmt zwar den Bauern, aber nach 3…Nxe5 ist deine Dame weg.')
    expect(text).toContain('Unterm Strich verlierst du einen Turm und eine Figur.')
  })

  it('finds a knight fork in the best line', () => {
    // Nd5-c7+ attacks the king on e8 and the rook on a8.
    const fen = 'r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1'
    const text = explainMistake({
      fenBefore: fen,
      mover: 'white',
      played: 'Ke2',
      playedLine: ['Ra5'],
      best: 'Nc7+',
      bestLine: ['Kd7', 'Nxa8'],
      evalPlayed: { cp: 0 },
      evalBest: { cp: 500 },
    })
    expect(text).toContain('Nc7+ ist eine Gabel gegen König und Turm, du gewinnst einen Turm.')
  })

  it('does not claim material the evaluation does not back', () => {
    const text = explainMistake({
      fenBefore: AFTER_NF3_D5,
      mover: 'white',
      played: 'e4',
      playedLine: ['dxe4'],
      best: 'd4',
      bestLine: [],
      evalPlayed: { cp: 20 },
      evalBest: { cp: 30 },
    })
    expect(text).not.toContain('Bauern')
  })

  it('returns null for an illegal move', () => {
    const input = { fenBefore: START, mover: 'white' as const, playedLine: [], bestLine: [] }
    expect(
      explainMistake({ ...input, played: 'e5', best: 'e4', evalPlayed: {}, evalBest: {} }),
    ).toBeNull()
  })
})

describe('explainGoodMove', () => {
  const base = {
    mover: 'white' as const,
    playedLine: [],
    bestLine: [],
    evalBefore: { cp: 20 },
    evalPlayed: { cp: 30 },
    evalBest: { cp: 30 },
  }

  it('says what a book move does', () => {
    expect(
      explainGoodMove({ ...base, fenBefore: START, played: 'e4', best: 'e4', quality: 'book' }),
    ).toBe('e4 besetzt das Zentrum.')
  })

  it('names a recapture and a better move for a merely good one', () => {
    // 1.e4 d5 2.exd5 Qxd5: the queen takes back; 3.Nc3 hits it.
    const fen = 'rnbqkbnr/ppp1pppp/8/3P4/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2'
    expect(
      explainGoodMove({
        ...base,
        mover: 'black',
        fenBefore: fen,
        played: 'Qxd5',
        best: 'Qxd5',
        quality: 'best',
        previous: 'exd5',
        previousCaptured: 'p',
      }),
    ).toBe('Qxd5 schlägt zurück, das Material ist wieder ausgeglichen.')
    const afterQxd5 = 'rnb1kbnr/ppp1pppp/8/3q4/8/8/PPPP1PPP/RNBQKBNR w KQkq - 0 3'
    expect(
      explainGoodMove({
        ...base,
        fenBefore: afterQxd5,
        played: 'd4',
        best: 'Nc3',
        quality: 'good',
      }),
    ).toBe('d4 besetzt das Zentrum. Noch genauer war Nc3, das greift die Dame auf d5 an.')
  })

  it('says when there was only one good move', () => {
    expect(
      explainGoodMove({
        ...base,
        fenBefore: START,
        played: 'Nf3',
        best: 'Nf3',
        quality: 'great',
        evalPlayed: { cp: 30 },
        evalSecond: { cp: -200 },
      }),
    ).toBe('Hier gab es nur einen guten Zug. Nf3 bringt den Springer ins Spiel.')
  })
})

describe('words', () => {
  it('material and evaluations', () => {
    expect(materialWords(3.2)).toBe('eine Figur')
    expect(materialWords(4)).toBe('eine Figur und einen Bauern')
    expect(materialWords(7)).toBe('etwa 7 Bauerneinheiten')
    expect(evalWords({ cp: 150 }, 'black')).toBe('−1,5')
    expect(evalWords({ mate: -2 }, 'black')).toBe('Mate in 2 für dich')
    expect(evalWords({ mate: 3 }, 'black', false)).toBe('Mate in 3 gegen Schwarz')
  })
})

describe('toSpeech', () => {
  it('spells English terms for the German voice', () => {
    expect(toSpeech('Ba6 ist ein Blunder. Best Move war Theory, Mate in 2.')).toBe(
      'Läufer a6 ist ein Blander. Best Muuv war Thiori, Meit in 2.',
    )
  })

  it('turns notation into words', () => {
    expect(toSpeech('Nach 3.Nxe5+ folgt O-O.')).toBe(
      'Nach Springer schlägt e5, Schach folgt kurze Rochade.',
    )
    expect(toSpeech('Besser war dxe4, Stockfish: +0,3 und −1,1.')).toBe(
      'Besser war d schlägt e4, Stockfish: plus 0,3 und minus 1,1.',
    )
    expect(toSpeech('8…e8=Q# und ♘f3 und Sf3')).toBe(
      'e8, wird Dame, Tschekmeit und Springer f3 und Springer f3',
    )
  })
})

describe('sentences', () => {
  it('splits for streaming playback', () => {
    expect(sentences('Oh nein. Wirklich?! Ja')).toEqual(['Oh nein.', 'Wirklich?!', 'Ja'])
  })
})

describe('lessonFor', () => {
  const base = {
    fenBefore: AFTER_NF3_D5,
    mover: 'white' as const,
    evalPlayed: { cp: -110 },
    evalBest: { cp: 30 },
  }

  it('names the patterns from the facts', () => {
    expect(
      lessonFor({ ...base, played: 'e4', playedLine: ['dxe4', 'Ng5'], best: 'd4', bestLine: [] })
        .id,
    ).toBe('hangingPiece')
    expect(
      lessonFor({ ...base, played: 'a3', playedLine: [], best: 'Nc3', bestLine: ['Nf6'] }).id,
    ).toBe('development')
    expect(
      lessonFor({
        ...base,
        played: 'a3',
        playedLine: [],
        best: 'd4',
        bestLine: [],
        evalPlayed: { mate: -2 },
      }).id,
    ).toBe('allowedMate')
  })

  it('counts recurring patterns', () => {
    const { hangingPiece, plan } = LESSONS
    expect(recurringLessons([hangingPiece, plan, hangingPiece])).toEqual([
      { lesson: hangingPiece, count: 2 },
    ])
  })
})
