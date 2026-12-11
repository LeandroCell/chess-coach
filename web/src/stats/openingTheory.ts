/**
 * Short opening theory for the opening table: idea, main line, plans for both
 * sides and one thing to remember. Hand-written general chess knowledge, no
 * engine evaluations; the main lines are checked for legality in the tests.
 * Keys are the family labels from games/openingName.ts.
 */

export interface Theory {
  /** What the opening is about, in one or two sentences. */
  idea: string
  /** Typical first moves in SAN, from the start position. */
  line: string[]
  white: string
  black: string
  /** A trap, a typical mistake or a rule of thumb. */
  remember: string
}

/** More specific notes for a variation, matched by a word in its name. */
interface VariationTheory {
  match: string
  idea: string
  line?: string[]
}

export const THEORY: Record<string, Theory & { variations?: VariationTheory[] }> = {
  "King's Pawn Opening": {
    idea: '1.e4 besetzt das Zentrum und öffnet Dame und Läufer f1 den Weg. Der Sammelname steht für Partien, die keine der großen benannten Eröffnungen erreichen.',
    line: ['e4', 'e5', 'Nf3', 'Nc6'],
    white: 'Schnell Springer und Läufer entwickeln, rochieren, mit d4 das Zentrum öffnen.',
    black:
      'Mit ...e5 oder ...c5 dagegenhalten, gleich schnell entwickeln, nicht zu viele Bauernzüge.',
    remember:
      'In offenen Stellungen zählt jedes Tempo: erst Leichtfiguren raus, dann rochieren, dann angreifen.',
    variations: [
      {
        match: 'leonardis',
        idea: 'Weiß spielt früh d3: solide, aber passiv. Schwarz bekommt leicht ein bequemes Spiel mit ...Nf6, ...d5 oder ...Bc5.',
        line: ['e4', 'e5', 'd3'],
      },
      {
        match: 'kings knight',
        idea: 'Nach 2.Nf3 greift Weiß sofort e5 an. 2...Nc6 ist die natürlichste Deckung und führt in Italienisch, Spanisch oder Schottisch.',
        line: ['e4', 'e5', 'Nf3', 'Nc6'],
      },
    ],
  },
  "Queen's Pawn Opening": {
    idea: '1.d4 kämpft um das Zentrum, der Bauer ist von der Dame gedeckt. Ruhigere, strategischere Partien als nach 1.e4.',
    line: ['d4', 'd5', 'Nf3', 'Nf6'],
    white: 'Mit c4 Druck auf d5 machen, oder Systeme wie London (Bf4, e3) für einen festen Aufbau.',
    black:
      'Mit ...d5 oder ...Nf6 dagegenhalten, später mit ...c5 oder ...e5 das Zentrum angreifen.',
    remember: 'Der Läufer c1 gehört vor e3 heraus, sonst sperrt ihn der eigene Bauer ein.',
    variations: [
      {
        match: 'zukertort',
        idea: 'Weiß spielt d4 und Nf3 und hält sich alle Systeme offen. Chigorin-Varianten mit ...Nc6 blockieren den c-Bauern, setzen aber auf schnelle Figurenaktivität.',
        line: ['d4', 'd5', 'Nf3', 'Nc6'],
      },
      {
        match: 'london',
        idea: 'Das London-System: Bf4, e3, Nf3, Bd3, c3. Ein fester Aufbau, den Weiß fast gegen alles spielen kann.',
        line: ['d4', 'd5', 'Bf4', 'Nf6', 'e3'],
      },
      {
        match: 'chigorin',
        idea: 'Schwarz entwickelt den Springer nach c6 vor dem c-Bauern. Aktiv und figurenorientiert, aber das Zentrum ist weniger stabil.',
        line: ['d4', 'd5', 'Nf3', 'Nc6'],
      },
    ],
  },
  'Italian Game': {
    idea: 'Der Läufer auf c4 zielt auf f7, den schwächsten Punkt bei Schwarz. Klassisch, logisch, ideal zum Lernen.',
    line: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3'],
    white:
      'Ruhig mit c3 und d3 (Giuoco Pianissimo) aufbauen, später d4 oder Angriff am Königsflügel.',
    black: 'Spiegelbildlich ...Bc5 und ...Nf6, ...d6, rochieren; auf Ng5-Angriffe gegen f7 achten.',
    remember: 'Nach ...Nf6 droht oft Ng5 mit Angriff auf f7. Erst prüfen, ob f7 gedeckt ist.',
    variations: [
      {
        match: 'pianissimo',
        idea: 'Giuoco Pianissimo: Weiß spielt d3 statt d4. Langsames Manövrieren, Pläne mit Nbd2-f1-g3 und a4.',
        line: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3'],
      },
      {
        match: 'four knights',
        idea: 'Beide Seiten entwickeln alle vier Springer. Symmetrisch und solide, wer zuerst sinnvoll das Zentrum öffnet, hat das bessere Spiel.',
        line: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Nc3'],
      },
    ],
  },
  'Ruy Lopez': {
    idea: 'Spanisch: Bb5 greift den Verteidiger von e5 an. Eine der tiefsten Eröffnungen überhaupt, mit langfristigem Druck.',
    line: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O'],
    white: 'Rochieren, Re1, c3 und d4: großes Zentrum, Druck auf e5.',
    black: 'Mit ...a6 und ...b5 den Läufer vertreiben, solide ...Be7 und ...d6.',
    remember: 'Bxc6 und Nxe5 klappt früh meist nicht: nach ...Qd4 holt Schwarz den Bauern zurück.',
  },
  'Scotch Game': {
    idea: 'Schottisch: Weiß öffnet mit 3.d4 sofort das Zentrum. Offene Linien und schnelles Figurenspiel.',
    line: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4'],
    white: 'Zentralen Springer d4 nutzen, schnell Nc3, Be2/Bc4, rochieren.',
    black: 'Mit ...Bc5 oder ...Nf6 aktiv werden, den Springer d4 angreifen.',
    remember:
      'Nach dem Tausch auf d4 steht ein weißer Springer zentral. Nicht passiv werden, sondern ihn angreifen.',
    variations: [
      {
        match: 'd6',
        idea: 'Mit 3...d6 deckt Schwarz e5 passiv statt zu tauschen. Weiß bekommt mit dxe5 oder d5 leicht Raum und das angenehmere Spiel.',
        line: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'd6'],
      },
    ],
  },
  'Scotch Gambit': {
    idea: 'Weiß opfert nach 3.d4 exd4 4.Bc4 einen Bauern für schnelle Entwicklung und Angriff auf f7.',
    line: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Bc4'],
    white: 'Schnell rochieren, e5 und Ng5 als Angriffsideen.',
    black: '...Nf6 oder ...Bc5, den Mehrbauern nicht um jeden Preis halten.',
    remember:
      'Gambits bestrafen Gier: lieber zurückgeben und entwickeln als den Bauern festhalten.',
  },
  'Four Knights Game': {
    idea: 'Vierspringerspiel: beide Seiten entwickeln die Springer zuerst. Solide und symmetrisch.',
    line: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6'],
    white: 'Mit Bb5 (Spanisch) oder d4 (Schottisch) Spannung erzeugen.',
    black: 'Symmetrie halten, ...Bb4 oder ...Bc5, rochieren.',
    remember: 'In symmetrischen Stellungen gewinnt, wer als Erster einen sinnvollen Plan hat.',
  },
  'Two Knights Defense': {
    idea: 'Schwarz spielt nach Bc4 sofort ...Nf6 und greift e4 an, statt den Läufer zu spiegeln.',
    line: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'],
    white: '4.Ng5 greift f7 an (scharf), oder ruhig 4.d3.',
    black: 'Nach 4.Ng5 ist 4...d5 Pflicht. Auf 5.exd5 nicht ...Nxd5 (Fegatello), sondern ...Na5.',
    remember: 'Nach 4.Ng5 d5 5.exd5 Nxd5? droht Nxf7! mit Königsjagd.',
  },
  'Petrov Defense': {
    idea: 'Russisch: Schwarz greift mit 2...Nf6 sofort e4 an, statt e5 zu decken. Sehr solide, oft remislastig.',
    line: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'd6', 'Nf3', 'Nxe4', 'd4'],
    white: 'Nach Nxe5 erst ...d6 abwarten, dann Springer zurück und d4.',
    black: 'Erst ...d6, dann Nxe4. Nie sofort 3...Nxe4.',
    remember: 'Die klassische Falle: 3.Nxe5 Nxe4?? 4.Qe2! und der Springer e4 ist gefesselt.',
    variations: [
      {
        match: 'steinitz',
        idea: 'Mit 3.d4 öffnet Weiß sofort das Zentrum, statt e5 zu schlagen. Offeneres Spiel, Schwarz antwortet meist 3...Nxe4 oder 3...exd4.',
        line: ['e4', 'e5', 'Nf3', 'Nf6', 'd4'],
      },
    ],
  },
  'Philidor Defense': {
    idea: 'Schwarz deckt e5 mit 2...d6: solide, aber passiv; der Läufer f8 ist eingeschränkt.',
    line: ['e4', 'e5', 'Nf3', 'd6', 'd4'],
    white: 'Mit d4 und Nc3 Raum gewinnen, Druck auf e5.',
    black: '...Nf6, ...Be7, ...O-O und den e5-Stützpunkt halten.',
    remember:
      'Passive Aufstellungen brauchen Geduld: auf einen Befreiungsschlag mit ...c6/...d5 warten.',
  },
  "King's Gambit": {
    idea: 'Weiß opfert mit 2.f4 einen Bauern, um e5 wegzulocken und die f-Linie zu öffnen. Romantisch und scharf.',
    line: ['e4', 'e5', 'f4', 'exf4', 'Nf3'],
    white: 'Schnell Nf3, Bc4, d4 und O-O, Angriff über die f-Linie.',
    black: 'Annehmen und mit ...d5 Gegenspiel, oder ablehnen mit ...Bc5.',
    remember: 'Nach 2.f4 ist der weiße König geschwächt: Schach auf h4 immer im Blick behalten.',
  },
  'Vienna Game': {
    idea: 'Weiß spielt 2.Nc3 und hält sich f4 als Angriff offen. Flexibel und angriffslustig.',
    line: ['e4', 'e5', 'Nc3', 'Nf6', 'f4'],
    white: 'f4 oder Bc4 als Pläne, schnelle Entwicklung.',
    black: '...Nf6 und ...d5 zum Gegenschlag im Zentrum.',
    remember: 'Gegen f4-Ideen ist der Gegenstoß ...d5 im Zentrum oft die beste Antwort.',
  },
  "Bishop's Opening": {
    idea: 'Läuferspiel: 2.Bc4 zielt sofort auf f7 und hält sich Pläne mit d3, f4 oder Übergänge ins Italienische offen.',
    line: ['e4', 'e5', 'Bc4', 'Nf6', 'd3'],
    white: 'Flexibel mit d3, Nf3, c3; auf Fehler bei f7 lauern.',
    black: '...Nf6 greift e4 an, dann ...c6 und ...d5 für ein gutes Zentrum.',
    remember: 'Achte bei Bc4 plus Qh5 auf das Schäfermatt-Muster gegen f7.',
    variations: [
      {
        match: 'nc6',
        idea: 'Nach 2...Nc6 kommt man nach 3.Nf3 oft ins Italienische. Schwarz entwickelt natürlich und deckt e5.',
        line: ['e4', 'e5', 'Bc4', 'Nc6'],
      },
    ],
  },
  'Center Game': {
    idea: 'Mittelgambit: Weiß öffnet mit 2.d4 exd4 3.Qxd4 das Zentrum, die Dame kommt aber früh heraus.',
    line: ['e4', 'e5', 'd4', 'exd4', 'Qxd4', 'Nc6', 'Qe3'],
    white: 'Dame nach e3, Nc3, Bd2 und lange Rochade.',
    black: 'Mit ...Nc6 Tempo gegen die Dame gewinnen, schnell entwickeln.',
    remember: 'Frühe Damenausflüge kosten Tempi: der Gegner entwickelt mit Tempo auf die Dame.',
  },
  'Danish Gambit': {
    idea: 'Weiß opfert bis zu zwei Bauern für zwei Läufer auf langen Diagonalen und schnellen Angriff.',
    line: ['e4', 'e5', 'd4', 'exd4', 'c3'],
    white: 'Läufer auf c4 und b2, schneller Angriff auf f7 und g7.',
    black: 'Mit ...d5 Material zurückgeben und entwickeln.',
    remember: 'Gegen Gambits: Entwicklung vor Material.',
  },
  'Ponziani Opening': {
    idea: 'Weiß bereitet mit 3.c3 den Zug d4 vor, nimmt dem Springer b1 aber das Feld c3.',
    line: ['e4', 'e5', 'Nf3', 'Nc6', 'c3', 'Nf6', 'd4'],
    white: 'd4 für ein großes Zentrum.',
    black: 'Sofortiges ...Nf6 oder ...d5 greift e4 an.',
    remember: 'Wenn der Gegner langsam spielt, sofort im Zentrum zuschlagen.',
  },
  'Elephant Gambit': {
    idea: 'Schwarz spielt 2...d5 und opfert einen Bauern für schnelles Spiel. Riskant.',
    line: ['e4', 'e5', 'Nf3', 'd5', 'exd5'],
    white: 'Ruhig entwickeln und den Mehrbauern behalten.',
    black: 'Auf Initiative setzen, Figuren schnell aktivieren.',
    remember: 'Fragwürdige Gambits: annehmen, entwickeln, nicht in Fallen laufen.',
  },
  'Latvian Gambit': {
    idea: 'Schwarz spielt 2...f5, ein sehr scharfes und riskantes Gegengambit.',
    line: ['e4', 'e5', 'Nf3', 'f5', 'Nxe5'],
    white: 'Mit Nxe5 und Qh5+-Ideen den geschwächten schwarzen König angreifen.',
    black: 'Nur mit genauer Vorbereitung spielbar.',
    remember: 'Ein früher f-Bauernzug schwächt die Diagonale e8-h5.',
  },
  'Sicilian Defense': {
    idea: 'Sizilianisch: 1...c5 bekämpft d4 von der Seite. Unsymmetrisch und kämpferisch, die beliebteste Antwort auf 1.e4.',
    line: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3'],
    white: 'Mit d4 öffnen, Entwicklungsvorsprung nutzen, oft Angriff am Königsflügel.',
    black:
      'Halboffene c-Linie, Gegenspiel am Damenflügel, das Zentrum nach dem Tausch c5xd4 überlegen.',
    remember:
      'Weiß greift meist den König an, Schwarz den Damenflügel: wer schneller ist, gewinnt.',
  },
  'French Defense': {
    idea: 'Französisch: 1...e6 und 2...d5. Schwarz baut eine feste Bauernkette, der Läufer c8 bleibt aber eingesperrt.',
    line: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Nf6'],
    white: 'Mit e5 Raum am Königsflügel gewinnen, Angriff.',
    black: 'Mit ...c5 und ...f6 die weiße Bauernkette an der Basis angreifen.',
    remember: 'Bauernketten greift man an der Basis an: gegen d4/e5 also mit ...c5.',
    variations: [
      {
        match: 'normal',
        idea: 'Nach 3.Nc3 kommen die großen Hauptsysteme (Winawer mit ...Bb4, Klassisch mit ...Nf6). Weiß verteidigt e4 mit dem Springer.',
        line: ['e4', 'e6', 'd4', 'd5', 'Nc3'],
      },
    ],
  },
  'Caro-Kann Defense': {
    idea: 'Caro-Kann: 1...c6 und 2...d5. Solide wie Französisch, aber der Läufer c8 kommt vor ...e6 heraus.',
    line: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5'],
    white: 'Raum mit e5 (Vorstoß) oder Druck über Entwicklung.',
    black: '...Bf5 oder ...Bg4, dann ...e6 und ein sehr stabiles Zentrum.',
    remember: 'Erst den Läufer raus, dann ...e6: sonst wird er eingesperrt.',
  },
  'Scandinavian Defense': {
    idea: 'Skandinavisch: 1...d5 schlägt sofort auf e4 zurück. Klar und direkt, die schwarze Dame kommt aber oft früh ins Spiel.',
    line: ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5'],
    white: 'Mit Nc3 Tempo auf die Dame gewinnen, schnell entwickeln, d4.',
    black: 'Dame auf a5 oder d6, dann ...Nf6, ...c6, ...Bf5: ein Caro-Kann-ähnlicher Aufbau.',
    remember:
      'Die frühe Dame ist Zielscheibe: ihr ein sicheres Feld geben, bevor man weiter entwickelt.',
    variations: [
      {
        match: 'modern',
        idea: 'Moderne Variante: 2...Nf6 und der Springer schlägt auf d5 zurück statt der Dame. Weiß bekommt etwas Raum, Schwarz spart Tempi.',
        line: ['e4', 'd5', 'exd5', 'Nf6', 'd4', 'Nxd5'],
      },
      {
        match: 'closed',
        idea: 'Weiß spielt nicht exd5, sondern schiebt e5 oder deckt mit Nc3. Das Spiel wird eher geschlossen, Schwarz entwickelt dann bequem.',
        line: ['e4', 'd5', 'Nc3'],
      },
    ],
  },
  'Pirc Defense': {
    idea: 'Pirc: Schwarz lässt Weiß das Zentrum und greift es später mit ...e5 oder ...c5 an. Hypermodern.',
    line: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6'],
    white: 'Großes Zentrum, Angriff mit f4 oder Be3/Qd2/Bh6.',
    black: 'Fianchetto mit ...g6/...Bg7, rochieren, dann ...e5 oder ...c5.',
    remember: 'Wer das Zentrum hergibt, muss es später angreifen, sonst erstickt man.',
    variations: [
      {
        match: 'bc4',
        idea: 'Nach 2.Bc4 zielt Weiß früh auf f7. Schwarz entwickelt mit ...Nf6 mit Tempo gegen e4 und bleibt flexibel.',
        line: ['e4', 'd6', 'Bc4', 'Nf6'],
      },
    ],
  },
  'Modern Defense': {
    idea: 'Moderne Verteidigung: sofort ...g6 und ...Bg7, ähnlich Pirc, aber noch flexibler.',
    line: ['e4', 'g6', 'd4', 'Bg7', 'Nc3', 'd6'],
    white: 'Zentrum ausbauen, Angriff mit Be3/Qd2.',
    black: 'Druck vom Läufer g7 auf das Zentrum, später ...c5 oder ...e5.',
    remember: 'Der Läufer g7 ist das Herz der Stellung: nicht ohne Not tauschen.',
  },
  'Alekhine Defense': {
    idea: 'Aljechin: 1...Nf6 lockt die weißen Bauern nach vorn, um sie später als Ziel anzugreifen.',
    line: ['e4', 'Nf6', 'e5', 'Nd5', 'd4', 'd6'],
    white: 'Raum nehmen, aber das Zentrum gut decken.',
    black: 'Mit ...d6 und Figurendruck die vorgerückten Bauern angreifen.',
    remember: 'Vorgerückte Bauern sind stark, solange sie gedeckt sind, sonst Ziele.',
  },
  "Owen's Defense": {
    idea: 'Schwarz fianchettiert mit 1...b6 den Damenläufer. Selten und etwas passiv.',
    line: ['e4', 'b6', 'd4', 'Bb7'],
    white: 'Zentrum aufbauen, e4 gut decken.',
    black: 'Druck vom Läufer b7 auf e4.',
    remember: 'Gegen Fianchetto-Läufer die Diagonale verstellen oder gut decken.',
  },
  'Nimzowitsch Defense': {
    idea: 'Schwarz antwortet 1...Nc6 und hält sich ...e5 oder ...d5 offen. Ungewöhnlich, aber spielbar.',
    line: ['e4', 'Nc6', 'd4', 'd5'],
    white: 'Großes Zentrum, Nc3, Entwicklung.',
    black: 'Druck auf d4, Figurenspiel.',
    remember: 'Seltene Eröffnungen: mit gesunden Prinzipien antworten.',
  },
  "Queen's Gambit": {
    idea: 'Damengambit: 2.c4 greift d5 an, um das Zentrum zu übernehmen. Kein echtes Gambit, Weiß holt den Bauern meist zurück.',
    line: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6'],
    white: 'Druck auf d5, Entwicklung, Minoritätsangriff am Damenflügel.',
    black: 'd5 halten (...e6/...c6) oder annehmen und später zurückgeben.',
    remember: 'Nach ...dxc4 lieber entwickeln als den Bauern mit ...b5 zu verteidigen.',
  },
  "Queen's Gambit Declined": {
    idea: 'Abgelehntes Damengambit: Schwarz hält d5 mit ...e6. Sehr solide, der Läufer c8 bleibt das Sorgenkind.',
    line: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7'],
    white: 'Druck auf d5, Fesselung mit Bg5, später Minoritätsangriff b4-b5.',
    black: 'Solide entwickeln, ...c5 oder ...e5 zur Befreiung.',
    remember:
      'Bei ...Nbd7 und Bg5 aufpassen: Nxd5?? scheitert oft an ...Nxd5 mit Damengewinn-Motiv.',
    variations: [
      {
        match: 'chigorin',
        idea: 'Chigorin-Verteidigung (2...Nc6): Schwarz setzt auf Figurenaktivität statt Bauernstabilität. Ungewöhnlich, Weiß bekommt oft das Läuferpaar.',
        line: ['d4', 'd5', 'c4', 'Nc6'],
      },
    ],
  },
  "Queen's Gambit Accepted": {
    idea: 'Schwarz nimmt mit 2...dxc4 an und gibt das Zentrum für freie Entwicklung her.',
    line: ['d4', 'd5', 'c4', 'dxc4', 'Nf3', 'Nf6', 'e3'],
    white: 'e3 und Bxc4, großes Zentrum.',
    black: 'Nicht am Bauern festhalten, sondern ...c5 und Entwicklung.',
    remember: 'Den Gambitbauern zurückzugeben ist normal, ihn mit ...b5 zu halten meist falsch.',
  },
  'Slav Defense': {
    idea: 'Slawisch: 2...c6 deckt d5, ohne den Läufer c8 einzusperren.',
    line: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'dxc4'],
    white: 'a4 gegen ...b5, dann e3 und Bxc4.',
    black: '...Bf5 oder ...Bg4 entwickeln, solides Zentrum.',
    remember: 'Vor ...e6 den Läufer c8 entwickeln.',
  },
  'Semi-Slav Defense': {
    idea: 'Halbslawisch: ...c6 und ...e6 zusammen. Sehr fest, aber mit scharfen Hauptvarianten.',
    line: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'e6'],
    white: 'e3 und Bd3 oder Bg5 für scharfes Spiel.',
    black: '...dxc4 und ...b5 zur Damenflügel-Expansion.',
    remember: 'Feste Stellungen brauchen einen Befreiungsplan: ...e5 oder ...c5.',
  },
  'London System': {
    idea: 'London: d4, Bf4, e3, Nf3, c3, Bd3. Ein universeller, fester Aufbau mit wenig Theorie.',
    line: ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'e6', 'Nf3', 'c5', 'c3'],
    white: 'Aufbau stehen lassen, später Ne5 und Königsangriff.',
    black: 'Mit ...c5 und ...Qb6 den Punkt b2 angreifen.',
    remember: 'Achtung im London: ...Qb6 trifft b2, nach Bf4 fehlt dort der Verteidiger.',
  },
  'Jobava London': {
    idea: 'London mit Nc3 statt c3: aggressiver, oft mit Nb5-Ideen gegen c7.',
    line: ['d4', 'd5', 'Nc3', 'Nf6', 'Bf4'],
    white: 'Nb5 gegen c7, schneller Angriff.',
    black: 'c7 decken, mit ...c5 kontern.',
    remember: 'Gegen frühe Springerausflüge die Einbruchsfelder rechtzeitig decken.',
  },
  'Colle System': {
    idea: 'Colle: d4, Nf3, e3, Bd3, c3 und später e4. Ruhiger Aufbau mit Königsangriffsideen.',
    line: ['d4', 'd5', 'Nf3', 'Nf6', 'e3', 'e6', 'Bd3'],
    white: 'Mit e4 das Zentrum öffnen, Läuferopfer auf h7 als Motiv.',
    black: 'Rechtzeitig ...c5 und ...Nc6, h7 im Blick.',
    remember: 'Läufer auf d3 plus Springer plus Dame: das klassische Läuferopfer auf h7.',
  },
  'Stonewall Attack': {
    idea: 'Steinmauer: d4, e3, f4, c3, Bd3. Fester Bauernkeil, Springer nach e5, Angriff am Königsflügel.',
    line: ['d4', 'd5', 'e3', 'Nf6', 'Bd3', 'e6', 'f4'],
    white: 'Ne5, Qf3, g4: Angriff auf den König.',
    black: 'Das Loch auf e4 nutzen, Tausch des guten weißen Läufers.',
    remember: 'Die Stonewall lässt ein Loch auf e4: Figuren dorthin stellen.',
  },
  'Trompowsky Attack': {
    idea: 'Trompowsky: 2.Bg5 gegen ...Nf6, um den Springer zu fesseln oder zu tauschen.',
    line: ['d4', 'Nf6', 'Bg5', 'e6', 'e4'],
    white: 'Doppelbauern erzeugen oder schnell e4.',
    black: '...Ne4 oder ...e6 und ...h6.',
    remember: 'Läufer gegen Springer zu tauschen ist gut, wenn es dem Gegner Doppelbauern bringt.',
  },
  'Torre Attack': {
    idea: 'Torre: d4, Nf3, Bg5 und e3. Ein ruhiger Aufbau mit Fesselung.',
    line: ['d4', 'Nf6', 'Nf3', 'e6', 'Bg5'],
    white: 'e3, Bd3, Nbd2 und später e4.',
    black: '...c5, ...h6 und den Läufer zur Entscheidung zwingen.',
    remember: 'Fesselungen löst man mit ...h6 und ...g5 nur, wenn der König sicher bleibt.',
  },
  'Catalan Opening': {
    idea: 'Katalanisch: Damengambit plus Fianchetto mit g3 und Bg2. Langfristiger Druck auf die lange Diagonale.',
    line: ['d4', 'Nf6', 'c4', 'e6', 'g3', 'd5', 'Bg2'],
    white: 'Druck auf b7 und d5 über die Diagonale.',
    black: '...dxc4 und den Damenflügel entwickeln.',
    remember: 'Der Läufer g2 ist die Seele der Eröffnung.',
  },
  'Nimzo-Indian Defense': {
    idea: 'Nimzo-Indisch: ...Bb4 fesselt den Springer c3 und kämpft um e4.',
    line: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4'],
    white: 'Läuferpaar erzwingen, Zentrum mit e4.',
    black: 'Bxc3 für Doppelbauern, Kontrolle über e4.',
    remember: 'Läuferpaar gegen schlechte Bauernstruktur: ein klassischer Tausch von Vorteilen.',
  },
  "Queen's Indian Defense": {
    idea: 'Damenindisch: ...b6 und ...Bb7 kontrollieren e4 von der Seite.',
    line: ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'b6'],
    white: 'g3 und Bg2 gegen den Läufer b7.',
    black: 'e4 kontrollieren, solide entwickeln.',
    remember: 'Wer das Feld e4 kontrolliert, kontrolliert das Spiel.',
  },
  "King's Indian Defense": {
    idea: 'Königsindisch: Schwarz lässt Weiß das Zentrum und greift später mit ...e5 und ...f5 den König an.',
    line: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O'],
    white: 'Großes Zentrum, Angriff am Damenflügel mit c5.',
    black: '...e5, ...f5 und Königsangriff.',
    remember: 'Bei entgegengesetzten Plänen zählt jedes Tempo: wer zuerst durchbricht, gewinnt.',
  },
  "King's Indian Attack": {
    idea: 'Königsindischer Angriff: Weiß spielt den Königsindisch-Aufbau mit Nf3, g3, Bg2, d3, O-O und e4.',
    line: ['Nf3', 'd5', 'g3', 'Nf6', 'Bg2', 'e6', 'O-O'],
    white: 'e4-e5 und Königsangriff.',
    black: 'Raum am Damenflügel mit ...c5, ...b5.',
    remember: 'Ein universeller Aufbau, aber nicht stur: auf die Bauernstruktur reagieren.',
  },
  'Grünfeld Defense': {
    idea: 'Grünfeld: Schwarz lässt Weiß ein großes Zentrum bauen und greift es mit ...d5, ...Bg7 und ...c5 an.',
    line: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5'],
    white: 'Großes Zentrum mit e4, sicher halten.',
    black: 'Druck vom Läufer g7 und ...c5 auf d4.',
    remember: 'Ein großes Zentrum ist nur stark, solange es nicht zerfällt.',
  },
  'Dutch Defense': {
    idea: 'Holländisch: 1...f5 kontrolliert e4 und bereitet Königsangriff vor, schwächt aber den eigenen König.',
    line: ['d4', 'f5', 'c4', 'Nf6', 'g3', 'e6', 'Bg2'],
    white: 'Die Diagonale h5-e8 und das Feld e6 ausnutzen.',
    black: 'Stonewall- oder Leningrad-Aufbau, Angriff am Königsflügel.',
    remember: 'Nach ...f5 ist die Diagonale zum König offen: auf Qh5+ achten.',
  },
  'Benko Gambit': {
    idea: 'Benkö: Schwarz opfert mit ...b5 einen Bauern für dauerhaften Druck auf der a- und b-Linie.',
    line: ['d4', 'Nf6', 'c4', 'c5', 'd5', 'b5'],
    white: 'Den Mehrbauern behalten, Zentrum mit e4.',
    black: 'Türme auf a- und b-Linie, Läufer g7.',
    remember: 'Langfristige Kompensation ist oft mehr wert als ein Bauer.',
  },
  'Benoni Defense': {
    idea: 'Benoni: ...c5 gegen d4, Weiß schiebt d5. Unausgeglichene Stellungen mit Chancen für beide.',
    line: ['d4', 'Nf6', 'c4', 'c5', 'd5', 'e6', 'Nc3', 'exd5', 'cxd5', 'd6'],
    white: 'Raumvorteil, Durchbruch e4-e5.',
    black: 'Mehrheit am Damenflügel, ...b5.',
    remember: 'Gegen Raumvorteil braucht man aktive Figuren, nicht passive Deckung.',
  },
  'Budapest Gambit': {
    idea: 'Budapester Gambit: 2...e5 opfert einen Bauern für schnelles Figurenspiel.',
    line: ['d4', 'Nf6', 'c4', 'e5', 'dxe5', 'Ng4'],
    white: 'Den Bauern auf e5 halten (Bf4, Nf3).',
    black: 'Den Bauern zurückholen, aktive Figuren.',
    remember: 'Gegen Gambits: Material halten nur, wenn die Entwicklung nicht leidet.',
  },
  'Englund Gambit': {
    idea: 'Englund: 1...e5 gegen 1.d4. Fragwürdig, mit bekannten Fallen.',
    line: ['d4', 'e5', 'dxe5', 'Nc6', 'Nf3', 'Qe7'],
    white: 'Ruhig entwickeln, Fallen vermeiden.',
    black: 'Auf Fallen hoffen.',
    remember: 'Bekannte Falle: nach ...Qe7 und ...Qb4+ nicht gierig Bf4?? spielen, sonst fällt b2.',
  },
  'English Opening': {
    idea: 'Englisch: 1.c4 kontrolliert d5 von der Seite. Flexibel, oft ein umgedrehtes Sizilianisch.',
    line: ['c4', 'e5', 'Nc3', 'Nf6', 'g3', 'd5'],
    white: 'Fianchetto g3/Bg2, Druck auf d5 und den Damenflügel.',
    black: '...e5 und ein sizilianischer Aufbau mit vertauschten Farben.',
    remember: 'Mit Weiß in einem umgedrehten Sizilianer hat man ein Tempo mehr.',
    variations: [
      {
        match: 'reversed sicilian',
        idea: 'Umgedrehtes Sizilianisch: nach 1...e5 spielt Weiß einen Sizilianer mit einem Tempo mehr. Geschlossen mit g3 und Bg2.',
        line: ['c4', 'e5', 'Nc3', 'Nc6', 'g3'],
      },
    ],
  },
  'Réti Opening': {
    idea: 'Réti: 1.Nf3 und später c4. Hypermodern, greift das Zentrum von der Seite an.',
    line: ['Nf3', 'd5', 'c4', 'e6', 'g3'],
    white: 'Fianchetto und Druck auf d5.',
    black: 'Zentrum besetzen, aber nicht überdehnen.',
    remember: 'Das Zentrum muss man nicht besetzen, man kann es auch kontrollieren.',
  },
  "Bird's Opening": {
    idea: 'Bird: 1.f4 kontrolliert e5. Ein umgedrehtes Holländisch.',
    line: ['f4', 'd5', 'Nf3', 'Nf6', 'e3'],
    white: 'Kontrolle über e5, Königsangriff.',
    black: '1...e5 (From-Gambit) oder solide ...d5.',
    remember: 'Nach f4 ist die Diagonale e1-h4 geschwächt.',
  },
  "Van 't Kruijs Opening": {
    idea: '1.e3 ist ein bescheidener, flexibler Zug. Weiß hält sich d4, c4 oder Läuferaufbauten offen.',
    line: ['e3', 'd5', 'd4'],
    white: 'Normal entwickeln, oft Übergang in Damenbauernsysteme.',
    black: 'Das Zentrum mit ...d5 und ...e5 besetzen.',
    remember: 'Gegen passive Züge: Zentrum nehmen und entwickeln.',
  },
  'Indian Game': {
    idea: 'Indische Spiele: 1.d4 Nf6. Schwarz hält d5 frei und entscheidet später über den Aufbau.',
    line: ['d4', 'Nf6', 'c4', 'e6'],
    white: 'c4 und Nc3 für Zentrumskontrolle.',
    black: 'Je nach Aufbau ...g6 (Königsindisch), ...e6 (Nimzo/Damenindisch).',
    remember:
      'Flexibilität ist eine Stärke: erst entscheiden, wenn der Gegner sich festgelegt hat.',
    variations: [
      {
        match: 'tartakower',
        idea: 'Weiß spielt Nf3 und g3, Schwarz antwortet mit ...g6: ein ruhiges Fianchetto-Duell.',
        line: ['d4', 'Nf6', 'Nf3', 'g6', 'g3'],
      },
    ],
  },
}

/** Theory for a family and, if known, its variation (name as in the opening table). */
export function theoryFor(
  family: string,
  variation: string | null,
): (Theory & { variationIdea?: string }) | null {
  const t = THEORY[family]
  if (!t) return null
  const v = variation
    ? t.variations?.find((x) => variation.toLowerCase().includes(x.match))
    : undefined
  return v ? { ...t, line: v.line ?? t.line, variationIdea: v.idea } : t
}
