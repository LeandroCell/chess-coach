import type { Mistake } from '../analysis/classification.ts'

/**
 * Lines for the game replay. The speaker is an outside commentator watching your
 * game, not your opponent: no "thanks", no "my turn", no gloating over a win.
 */
export const COMMENTARY: Record<Mistake, readonly string[]> = {
  inaccuracy: [
    'Hm. Nicht falsch, aber auch nicht das Gelbe vom Ei.',
    'Kann man spielen. Muss man aber nicht.',
    'Da war mehr drin.',
    'Solide geht anders, aber es bleibt spielbar.',
  ],
  mistake: [
    'Uff. Da hat Stockfish kurz die Stirn gerunzelt.',
    'Das war ein Fehler, und der Gegner durfte sich freuen.',
    'Kurz nicht aufgepasst, und schon kippt die Stellung.',
    'Hier lohnt sich ein zweiter Blick.',
  ],
  blunder: [
    'Oh nein. Oh nein, nein, nein.',
    'Autsch. Das tut beim Zuschauen weh.',
    'Hier geht die Partie spürbar den Bach runter.',
    'Das Video davon würd ich nicht hochladen.',
  ],
}
