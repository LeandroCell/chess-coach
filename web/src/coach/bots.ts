/**
 * The coach's characters: one bot per 100 Elo from 100 to 3000, plus Stockfish
 * at full strength. Names, faces and stories are our own (no Chess.com bots).
 * A bot only sets the strength (`coachElo`); its moves come from the backend.
 */
import { ELO_MAX } from './coach.ts'

export interface Bot {
  elo: number
  name: string
  /** Emoji as the face. */
  face: string
  /** A few words under the name. */
  tagline: string
  /** Who they are and how they play, two short sentences. */
  story: string
  /** First line in the chat when the game starts. */
  greeting: string
}

export const BOTS: readonly Bot[] = [
  {
    elo: 100,
    name: 'Paul',
    face: '🧒',
    tagline: 'Sechs Jahre, erste Partie',
    story:
      'Paul hat Schach gestern zum ersten Mal gesehen. Bei ihm hüpft der Springer manchmal noch, wohin er will.',
    greeting: 'Hallo! Mama sagt, der Turm geht nur gerade. Stimmt das?',
  },
  {
    elo: 200,
    name: 'Oma Hilde',
    face: '👵',
    tagline: 'Spielt nach dem Kuchen',
    story:
      'Hilde spielt sonntags nach Kaffee und Kuchen, und zwar genau so lange, bis der Kaffee kalt ist. Figuren schlägt sie nur, wenn es höflich wäre.',
    greeting: 'Ach, wie schön, Besuch! Nimm dir ein Stück Kuchen, Kind.',
  },
  {
    elo: 300,
    name: 'Kevin',
    face: '🛹',
    tagline: 'Zieht schneller als er denkt',
    story:
      'Kevin fährt Skateboard und spielt Schach im selben Tempo. Meistens zieht er, bevor du deinen Zug ganz losgelassen hast.',
    greeting: 'Yo. Schnell eine, ich muss gleich los.',
  },
  {
    elo: 400,
    name: 'Lotte',
    face: '🎨',
    tagline: 'Hauptsache schön',
    story:
      'Lotte studiert Kunst und stellt ihre Figuren am liebsten symmetrisch auf. Ob sie gedeckt sind, ist ihr nicht so wichtig.',
    greeting: 'Ich finde, der Läufer sieht auf c4 einfach am besten aus.',
  },
  {
    elo: 500,
    name: 'Ben',
    face: '🍕',
    tagline: 'Kennt genau eine Falle',
    story:
      'Ben liefert Pizza aus und spielt in der Pause auf dem Handy. Er kennt das Schäfermatt und probiert es jedes Mal.',
    greeting: 'Kleiner Tipp: Pass auf f7 auf. Oder auch nicht, hehe.',
  },
  {
    elo: 600,
    name: 'Frau Yilmaz',
    face: '📚',
    tagline: 'Leitet die Schach-AG',
    story:
      'Frau Yilmaz ist Grundschullehrerin und leitet die Schach-AG. Sie erklärt geduldig, nimmt aber jede hängende Figur mit.',
    greeting: 'Schön, dass du da bist. Erst entwickeln, dann angreifen, ja?',
  },
  {
    elo: 700,
    name: 'Jonas',
    face: '🎮',
    tagline: 'Greift immer an',
    story:
      'Jonas hat Schach über Streams entdeckt. Er greift an, ob es passt oder nicht, und schreibt dabei „gg ez“ in den Chat.',
    greeting: 'Let’s go. Ich hoffe, dein König hat Urlaub gebucht.',
  },
  {
    elo: 800,
    name: 'Macy',
    face: '🎧',
    tagline: 'Spielt immer Italienisch',
    story:
      'Macy hört beim Spielen Musik und summt bei jedem guten Zug mit. Mit Weiß spielt sie immer die Italienische Partie, und zwar ziemlich ordentlich.',
    greeting: 'Hi! Kopfhörer sind drin, du kannst trotzdem reden.',
  },
  {
    elo: 900,
    name: 'Herr Brandt',
    face: '☕',
    tagline: 'Park-Schach seit 1974',
    story:
      'Herr Brandt spielt jeden Tag im Park am Steintisch. Er spielt langsam, schenkt dir nichts und kommentiert jeden Zug mit „Soso“.',
    greeting: 'Soso. Ein junger Mensch. Setz dich.',
  },
  {
    elo: 1000,
    name: 'Sophie',
    face: '🏃‍♀️',
    tagline: 'Gibt nie auf',
    story:
      'Sophie läuft Marathon und spielt Schach genauso: zäh. Verlorene Stellungen verteidigt sie, bis du müde wirst.',
    greeting: 'Ich hab Zeit. Viel Zeit.',
  },
  {
    elo: 1100,
    name: 'Malik',
    face: '🧑‍🍳',
    tagline: 'Liebt scharfe Gambits',
    story:
      'Malik ist Koch und spielt zwischen den Schichten. Er mag Gambits so scharf wie sein Essen und opfert gern einen Bauern für Tempo.',
    greeting: 'Heute auf der Karte: ein Bauer, gratis. Mit Haken.',
  },
  {
    elo: 1200,
    name: 'Greta',
    face: '🐝',
    tagline: 'Baut Wabe um Wabe',
    story:
      'Greta ist Imkerin im Allgäu. Sie baut ihre Stellung ruhig auf, Feld für Feld, und sticht erst zu, wenn alles steht.',
    greeting: 'Ganz ruhig. Wir haben den ganzen Nachmittag.',
  },
  {
    elo: 1300,
    name: 'Tobi',
    face: '🎸',
    tagline: 'Opfert aus Prinzip',
    story:
      'Tobi spielt Bass in einer Punkband. Er opfert gern Figuren, auch wenn er nicht immer weiß, wofür. Manchmal klappt es trotzdem.',
    greeting: 'Regeln sind langweilig. Material auch.',
  },
  {
    elo: 1400,
    name: 'Dr. Okafor',
    face: '🩺',
    tagline: 'Findet jede Schwäche',
    story:
      'Dr. Okafor ist Ärztin und spielt Schach wie eine Untersuchung: Sie sucht die schwache Stelle und drückt genau dort.',
    greeting: 'Dann wollen wir mal sehen, wo es wehtut.',
  },
  {
    elo: 1500,
    name: 'Leon',
    face: '🧗',
    tagline: 'Plant drei Züge voraus',
    story:
      'Leon klettert und plant Züge wie Griffe in der Wand: immer drei im Voraus. Ungesicherte Figuren mag er nicht.',
    greeting: 'Erst sichern, dann klettern. Gilt auch für Könige.',
  },
  {
    elo: 1600,
    name: 'Ingrid',
    face: '🧶',
    tagline: 'Vereinsmeisterin 1987',
    story:
      'Ingrid war 1987 Vereinsmeisterin und strickt bis heute beim Spielen. Sie kennt jede Falle in den alten Eröffnungen.',
    greeting: 'Oh, die Eröffnung kenne ich. Von 1983, glaube ich.',
  },
  {
    elo: 1700,
    name: 'Raphael',
    face: '⚽',
    tagline: 'Jugendtrainer im Verein',
    story:
      'Raphael trainiert die Jugend im Schachverein. Er spielt sauber und positionell, wie ein Lehrbuch auf zwei Beinen.',
    greeting: 'Zentrum, Entwicklung, Rochade. Du weißt Bescheid.',
  },
  {
    elo: 1800,
    name: 'Nora',
    face: '🔭',
    tagline: 'Rechnet wie ein Teleskop',
    story:
      'Nora ist Astrophysikerin und rechnet Varianten wie Umlaufbahnen. Lange Abtauschketten sind ihr Lieblingsgebiet.',
    greeting: 'Ich hab das schon mal durchgerechnet. Mehrmals.',
  },
  {
    elo: 1900,
    name: 'Viktor',
    face: '🎻',
    tagline: 'Elegant bis ins Endspiel',
    story:
      'Viktor spielt Geige in Wien und Schach mit derselben Eleganz. Im Endspiel wird er gnadenlos.',
    greeting: 'Ein Duett? Gern. Ich spiele die erste Stimme.',
  },
  {
    elo: 2000,
    name: 'Aylin',
    face: '🦊',
    tagline: 'Gerissen in der Taktik',
    story:
      'Aylin kommt aus dem Fernschach und spielt jetzt schnell. Sie stellt Fallen, die harmlos aussehen, bis sie zuschnappen.',
    greeting: 'Keine Sorge, ich beiße nicht. Meistens.',
  },
  {
    elo: 2100,
    name: 'Henrik',
    face: '⛵',
    tagline: 'Liebt lange Manöver',
    story:
      'Henrik segelt in Kiel und mag lange Manöverpartien. Er wartet auf den richtigen Wind und kreuzt dann vor deinem König.',
    greeting: 'Leinen los. Das wird eine lange Fahrt.',
  },
  {
    elo: 2200,
    name: 'Mira',
    face: '⚡',
    tagline: 'Candidate Master, Blitz',
    story:
      'Mira ist Candidate Master und Blitz-Spezialistin. Taktiken findet sie in Sekunden, Fehler bestraft sie sofort.',
    greeting: 'Ich hoffe, du bist wach. Ich bin es.',
  },
  {
    elo: 2300,
    name: 'Konstantin',
    face: '🎓',
    tagline: 'FIDE-Meister und Professor',
    story:
      'Konstantin ist FIDE-Meister und Mathematikprofessor. Zu jeder Eröffnung hat er ein Buch geschrieben, veröffentlicht hat er keins.',
    greeting: 'Interessant. Darüber habe ich ein Kapitel. Kapitel 14.',
  },
  {
    elo: 2400,
    name: 'Selin',
    face: '🏹',
    tagline: 'Internationale Meisterin',
    story:
      'Selin ist Internationale Meisterin und spielt in der Nationalmannschaft. Ihre Pläne treffen oft erst zehn Züge später.',
    greeting: 'Ziel erfasst.',
  },
  {
    elo: 2500,
    name: 'Arvid',
    face: '🧊',
    tagline: 'Remis? Nie.',
    story:
      'Arvid ist Großmeister aus Schweden und völlig ruhig am Brett. Ein Remis bietet er nie an und nimmt auch keins an.',
    greeting: 'Wir spielen bis zum Ende.',
  },
  {
    elo: 2600,
    name: 'Valentina',
    face: '🌹',
    tagline: 'Spielt nur auf Sieg',
    story:
      'Valentina hat große Turniere gewonnen und spielt kompromisslos auf Sieg. Sie liebt Angriffe auf den König, mit Stil.',
    greeting: 'Rosen sind rot. Dein König gleich auch.',
  },
  {
    elo: 2700,
    name: 'Grigori',
    face: '🐻',
    tagline: 'Alte Schule',
    story:
      'Grigori hat Schach in der alten sowjetischen Schule gelernt. Seine Endspiele laufen wie ein Uhrwerk.',
    greeting: 'Hm. Zeig mir, was du gelernt hast.',
  },
  {
    elo: 2800,
    name: 'Yuki',
    face: '🌊',
    tagline: 'Weltspitze',
    story: 'Yuki gehört zur Weltspitze. Ruhig wie das Meer, und dann kommt plötzlich die Welle.',
    greeting: 'Viel Glück. Wirklich.',
  },
  {
    elo: 2900,
    name: 'Phantom',
    face: '👻',
    tagline: 'Niemand kennt ihn',
    story:
      'Niemand hat Phantom je gesehen, nur seine Partien im Netz. Gegen Großmeister verliert er so gut wie nie.',
    greeting: '…',
  },
  {
    elo: 3000,
    name: 'Nova',
    face: '🤖',
    tagline: 'Engine mit Humor',
    story: 'Nova ist eine Engine mit Persönlichkeit. Gnade kennt sie nicht, Humor schon.',
    greeting: 'Ich habe 40 Millionen Stellungen durchgesehen. Deine war nicht dabei.',
  },
  {
    elo: ELO_MAX,
    name: 'Stockfish',
    face: '🐟',
    tagline: 'Volle Stärke',
    story:
      'Keine Geschichte, keine Bremse, nur die stärkste Engine der Welt. Ein Remis ist hier schon ein Erfolg.',
    greeting: 'Bereit.',
  },
]

/** The bot for a stored strength: exact match, else the nearest one. */
export function botFor(elo: number): Bot {
  return BOTS.reduce((best, bot) =>
    Math.abs(bot.elo - elo) < Math.abs(best.elo - elo) ? bot : best,
  )
}
