/**
 * The boss of every station: a name, a line at the start and a last word. Names and lines
 * are our own. The boss comments on the play beside the board, but never helps.
 */
export interface Boss {
  name: string
  intro: string
  /** Said when beaten. */
  last: string
}

type Row = readonly [name: string, intro: string, last: string]

/** [league][station]; the pieces are N R B Q R N K in every league (leagues.ts). */
const ROWS: readonly (readonly Row[])[] = [
  [
    ['Klepper Kurt', 'Matt in einem Zug? Das siehst du doch nie.', 'Na gut. Einer war dabei.'],
    ['Bröckel-Bernd', 'Bei mir hängt nichts. Glaube ich.', 'Oh. Der hing ja doch.'],
    ['Bruder Schräg', 'Meine Grundreihe ist sicher wie eine Kirche.', 'Amen.'],
    ['Fräulein Fauch', 'Gabeln? Ich esse mit den Fingern.', 'Aua. Zwei auf einmal!'],
    ['Wackelturm', 'Zwei Züge vorausdenken? Du?', 'Ich kippe ...'],
    ['Opa Galopp', 'Im Endspiel war ich schon vor deiner Geburt.', 'Ich brauche eine Pause.'],
    ['König Kleinkrone', 'Knie nieder, Bäuerlein!', 'Ein Bauer. Ein BAUER!'],
  ],
  [
    ['Ritter Rost', 'Ich gable dich, bevor du mich gabelst.', 'Es quietscht überall.'],
    [
      'Burgfried',
      'An meiner Mauer ist noch jeder zerschellt.',
      'Wer hat die Hintertür offen gelassen?',
    ],
    ['Pater Diagonal', 'Ich sehe dich. Von ganz weit weg.', 'Das sah ich nicht kommen.'],
    ['Lady Stachel', 'Stell dich ruhig hintereinander auf.', 'Aufgespießt. Wie peinlich.'],
    ['Der Vorhang', 'Was hinter mir steht? Nichts. Ehrlich.', 'Vorhang zu.'],
    ['Wilder Wotan', 'Kein Bauer kommt an mir vorbei!', 'Seit wann ist das eine Dame?'],
    ['König Hufeisen', 'Auf meinem Hof wird nicht gesprungen.', 'Vom Pferd getreten.'],
  ],
  [
    ['Sir Klemm', 'Beweg dich doch. Ach, geht ja nicht.', 'Jetzt sitze ich selbst fest.'],
    ['Eisenzinne', 'Durch mich geht kein Spieß.', 'Doch. Einer.'],
    ['Kardinal Krumm', 'Geradeaus denken ist etwas für Anfänger.', 'Ich beichte alles.'],
    [
      'Gräfin Gift',
      'Zwei Züge, mein Lieber. Mehr gebe ich dir nicht.',
      'Du hast nur zwei gebraucht.',
    ],
    ['Torwächter', 'Ich lasse mich nicht ablenken. Was war das?', 'Ich habe weggeschaut.'],
    ['Schattenross', 'Du siehst mich erst, wenn es zu spät ist.', 'Licht! Macht das Licht aus!'],
    ['König Eckbert', 'In meiner Ecke bin ich unbesiegbar.', 'Die Ecke war eine Falle.'],
  ],
  [
    ['Baron Langsam', 'Turmendspiele sind immer remis. Immer.', 'Fast immer.'],
    ['Die Festung', 'Ich stehe hier seit 600 Jahren.', 'Und jetzt liege ich.'],
    ['Abt Eiskalt', 'Du opferst? Danke für das Geschenk.', 'Es war vergiftet.'],
    ['Baronin Blitz', 'Schach von zwei Seiten kannst du nicht.', 'Und ob du kannst.'],
    ['Der Koloss', 'Drei Züge. Rechne ruhig. Ich warte.', 'Du hast richtig gerechnet.'],
    ['Irrlicht', 'Schau mal, da drüben!', 'Du hast nicht hingeschaut.'],
    ['König Granit', 'Mich hat noch nie jemand bewegt.', 'Ich rolle.'],
  ],
  [
    ['Sturmreiter', 'Dein Königsflügel sieht zugig aus.', 'Meiner leider auch.'],
    ['Magnetberg', 'Komm näher. Noch ein Feld.', 'Ich war es, der zu nah kam.'],
    ['Inquisitor Schief', 'Ich stelle hier die Fragen.', 'Keine weiteren Fragen.'],
    ['Die Schwarze Witwe', 'Eine Dame opfert man nicht. Oder?', 'Ein schönes Opfer. Meins.'],
    ['Donnerturm', 'Nach drei Zügen ist hier Ruhe.', 'Ruhe.'],
    ['Phantom', 'Der Zug, den du nicht siehst, bin ich.', 'Gesehen.'],
    ['König Obsidian', 'Deine Dame wird mir gut stehen.', 'Sie steht dir besser.'],
  ],
  [
    ['Wüterich', 'Angriff, Angriff, Angriff! Verteidige das mal.', 'Verteidigt. Unfassbar.'],
    ['Das Bollwerk', 'Doppelschach hält mich nicht auf.', 'Es hält mich auf.'],
    ['Der Flüsterer', 'Psst. Der beste Zug macht keinen Lärm.', 'So leise. So tödlich.'],
    ['Kaiserin Kalt', 'Nichts lenkt mich von dir ab.', 'Ein Moment. Nur ein Moment!'],
    ['Titan', 'Dein König kommt freiwillig zu mir.', 'Meiner ging zuerst.'],
    ['Letzter Reiter', 'Hier endet jeder Ritt.', 'Auch meiner.'],
    ['König Nimmermatt', 'Ich heiße nicht ohne Grund so.', 'Ich brauche einen neuen Namen.'],
  ],
  [
    ['Nachtmahr', 'Ich war der letzte Albtraum vieler Meister.', 'Wach auf. Du hast gewonnen.'],
    ['Weltenpfeiler', 'Wenn ich falle, fällt alles.', 'Dann falle eben alles.'],
    ['Orakel', 'Ich kenne deinen Zug. Er ist falsch.', 'Das stand nicht in den Sternen.'],
    ['Die Unendliche', 'Du bist nur ein weiterer Bauer.', 'Und wurdest zur Dame.'],
    ['Monolith', 'Ich denke in Jahrhunderten.', 'Ein Zug hat gereicht.'],
    ['Apokalypso', 'Nach mir kommt nur noch der König.', 'Er hat Angst vor dir.'],
    ['Der Ewige König', 'Alle enden bei mir. Auch du.', 'Der König ist tot. Lang lebe der König.'],
  ],
]

export const bossOf = (league: number, station: number): Boss => {
  const [name, intro, last] = ROWS[league][station]
  return { name, intro, last }
}

const GLOATS = [
  'Haha! Daneben.',
  'War das Absicht?',
  'Sehr gut. Für mich.',
  'Schau noch mal genau hin.',
  'Das merke ich mir.',
  'Knapp. Aber falsch.',
  'Du machst es mir leicht.',
]
const NERVOUS = [
  'Das war Glück.',
  'Moment mal ...',
  'Hör auf damit!',
  'Wer hat dir das beigebracht?',
  'Wachen? WACHEN!',
]

/** What the boss says now. `number` = enemies beaten, `misses` and `run` as in the progress. */
export function bossSays(
  boss: Boss,
  state: { number: number; misses: number; run: number; missed: boolean },
): string {
  if (state.missed) return GLOATS[(state.misses + state.number) % GLOATS.length]
  if (state.number === 9) return 'Genug! Jetzt spielst du gegen mich.'
  if (state.run >= 3 && state.number > 1) return NERVOUS[state.number % NERVOUS.length]
  return boss.intro
}
