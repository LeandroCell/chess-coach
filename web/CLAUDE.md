# web/ – Person B (Justin): Spielen & Trainieren

Ergänzt die Root-`CLAUDE.md`. Diese Session ändert **nur Dateien in `web/`**. Änderungen an `contracts/`, `backend/`, `engine/` oder Root-Dateien nur vorschlagen.

Branches: `b/<thema>`.

**Nächste Aufgabe:** erste offene `B:`-Aufgabe der aktuellen Phase in `docs/roadmap.md`.

## Stack

Tab-Icon: klassischer Springer (cburnett aus `@lichess-org/chessground`, GPL-3.0) in `public/favicon.svg`.

React + TypeScript + Vite, `chessground` (Brett), `chess.js` (Regeln), `vitest`, `eslint`, `prettier`. Paketmanager: `pnpm` (Lockfile nur in `web/`).

- Brett-Paket ist `@lichess-org/chessground` (das alte npm-Paket `chessground` ist als veraltet markiert). Lizenz **GPL-3.0** wie Stockfish/Maia: privat unkritisch, vor einer Veröffentlichung prüfen.
- Bauernumwandlung in allen Modi über `PromotionPicker.tsx` (Auswahl direkt auf dem Brett über dem Umwandlungsfeld, Tasten D/S/T/L, Escape oder Klick daneben bricht ab; Lage in `promotion.ts`). Nicht im Seitenpanel nachbauen.
- `src/board/game.ts`: dünne Schicht über `chess.js` (legale Züge, Status, Umwandlung) mit Tests. `ChessBoard.tsx` ist der React-Wrapper um chessground, `PlayBoard.tsx` das freie Spiel auf eigenem Brett.

## Befehle

> Alles aus `web/` heraus ausführen. TypeScript ist bewusst auf `~6.0` gepinnt: `typescript-eslint` unterstützt TS 7 noch nicht (Peer `<6.1.0`). Hochziehen, sobald es das tut.

```bash
pnpm install          # Abhängigkeiten
pnpm dev              # Vite-Dev-Server
pnpm test             # vitest
pnpm lint             # eslint + gen:api:check
pnpm format           # prettier
pnpm gen:api          # TS-Typen aus ../contracts/openapi.json erzeugen (openapi-typescript)
pnpm gen:api:check    # schlägt fehl, wenn src/api/schema.gen.ts nicht zum Vertrag passt
pnpm build            # Typecheck + Build; muss vor dem PR grün sein
```

Die Skriptnamen in `package.json` beim Anlegen genau so wählen.

## Vertrag und Fixtures

- Typen werden **nur generiert** aus `contracts/openapi.json`, nie von Hand nachgebaut. Ein Vertragsbruch fällt dann beim Build auf.
  - Ausgabe: `src/api/schema.gen.ts` (eingecheckt, damit Vertragsänderungen im Diff sichtbar sind; nicht von Hand ändern, von eslint/prettier ausgenommen).
  - Schema-Typen direkt importieren: `import type { GameDetail } from './api/schema.gen.ts'`. Achtung: `Error` überdeckt das globale `Error`, daher `import type { Error as ApiError }`.
  - Nach `git rebase` auf `main` meldet `pnpm lint`, wenn sich der Vertrag geändert hat: dann `pnpm gen:api` ausführen und committen.
- `src/api/fixtures.ts` ordnet jede Fixture ihrer Vertrags-Antwort zu (Pfad, Methode, Status – vom Typsystem geprüft). `src/api/fixtures.test.ts` validiert jede Fixture **streng** gegen das Schema (auch keine undeklarierten Felder). Neue Fixture → Eintrag in `fixtures.ts`, sonst schlägt der Test fehl.
- Solange ein Endpunkt im Backend fehlt, gegen `contracts/fixtures/` arbeiten (z. B. Mock-Schicht, die Fixture-JSON liefert). Umschalten auf die echte API per Env-Variable.
  - Datenschicht: `src/api/client.ts` exportiert `api` (typisierter Client über `openapi-fetch`). Aufrufe immer darüber, z. B. `api.GET('/api/games/{gameId}', { params: { path: { gameId } } })`.
  - `VITE_API_MODE=fixtures` (Standard) beantwortet alles lokal über `src/api/fixtureFetch.ts`; `VITE_API_MODE=api` nutzt das Backend. Lokal in `web/.env.local` setzen (Vorlage `.env.example`). Im Dev-Server leitet Vite `/api` an `http://127.0.0.1:8000` weiter.
  - Fehlertexte mit `errorMessage(error)` anzeigen: `detail` ist bei 422 eine Liste.
- Partie-Wiedergabe: `src/games/GameReplay.tsx` lädt `/api/games/{gameId}`; Stellungen kommen aus `fenAfter`, Uhren aus `clockSeconds` (`src/games/replay.ts`). Brett-Bausteine `PlayerBar`, `MoveList`/`MoveNav` (Pfeiltasten) teilt sie mit dem freien Brett.
- Automatischer Import (`src/games/useAutoImport.ts`): nur im api-Modus mit Chess.com-Name (Einstellungen, sonst `VITE_CHESSCOM_USERNAME`). Startet `POST /api/imports` mit `since` = aktueller UTC-Monat beim Start, im Intervall aus den Einstellungen (Standard 3 min) und bei Fensterfokus; das Backend speichert nur neue Partien. Nur abgeschlossene Partien (Archiv), nie laufende.
- Fehlt ein Feld, zuerst eine Vertragsänderung vorschlagen, nicht im Frontend erfinden.
- **Vercel:** Das Projekt ist mit GitHub verbunden (Leandros Account, Issue #41). Jeder PR bekommt eine Preview, `main` geht in Produktion; Leandro nimmt sie an. Gebaut wird im api-Modus mit `VITE_API_BASE_URL=http://127.0.0.1:8000`, die Seite spricht also mit dem Backend auf dem eigenen Rechner (CORS im Backend). Läuft das Backend nicht, zeigt sie Fehler. Geschützt per Deployment Protection, nicht öffentlich. In `web/` ist dafür nichts weiter nötig.

## Einstellungen

- Reiter „Einstellungen“ steht immer ganz rechts (`src/settings/SettingsPage.tsx`).
- Jeder Reiter hat eine eigene Adresse (`src/routes.ts`, Issue #95): `/`, `/partien`, `/partien/<gameId>`, `/freies-brett`, `/puzzles`, `/liga`, `/errungenschaften`, `/einstellungen`. Reine History-API ohne Router-Bibliothek; Reiter sind Links (Mittelklick öffnet einen neuen Tab), Zurück/Vor über `popstate`. Auf Vercel liefert `web/vercel.json` für diese Pfade `index.html` aus (Root Directory des Projekts ist `web`), lokal macht Vite das selbst. Ein laufendes Coach-Spiel oder Puzzle geht beim Neuladen weiterhin verloren.
- Werte in `localStorage` (`chess-coach.settings.v1`), geprüft in `parseSettings` (`src/settings/settings.ts`), bereitgestellt über `SettingsProvider` / `useSettings()`.
- Wer „ich“ bin, entscheidet `useMe()` (`src/games/useMe.ts`) für alle Seiten: Der eingestellte Chess.com-Name gilt, wenn er in den importierten Partien vorkommt (so geschrieben wie dort), sonst der Spieler aus den meisten Partien (`homePlayer`). Grund: `localStorage` gilt pro Adresse, auf Vercel kann also ein anderer oder vertippter Name stehen als auf localhost. Die Einstellungen zeigen dann einen Hinweis mit „Übernehmen“ (`nameMismatch`). Der automatische Import wartet, bis der Name geprüft ist.
- Figuren (Einstellung `pieceSet`, Standard „Weich“): sieben Stile. Klassisch ist cburnett; Weich, Knubbel, Kristall, Bauhaus, Pixel und Spielsteine sind eigene, selbst gezeichnete Formen in `scripts/gen-pieces.mjs`. Erzeugt mit `node scripts/gen-pieces.mjs` nach `src/board/pieces/` (SVGs und `pieces.gen.css`, nicht von Hand ändern). Keine Chess.com-Figuren (z. B. „Neo“) übernehmen: deren Grafiken sind geschützt, das Repo ist öffentlich. Auswahl als Kacheln mit Springerpaar und Haken.
- Aussehen läuft über CSS-Variablen auf `:root` (`--board-light`, `--board-dark`, `--coord-scale`, `--accent`) und `data-pieces`. Design-Wünsche als neue Option dort einbauen, nicht fest im Code ändern.
- Hintergrund (Einstellung `backdrop`, Standard „Glut“): sieben Designs in `src/settings/backdrops.css` (Glut, Großes Brett, Sternennacht, Figuren, Neon, Clubraum, Schlicht), gesetzt als `data-backdrop` auf `:root`. Reines CSS auf `body::before`/`::after`, Bewegung nur über `transform`/`opacity` (kein Blur über animierten Ebenen), stillgestellt bei `prefers-reduced-motion`. Vorschau-Kacheln nutzen dieselben Regeln (`.backdrop-preview`).
- Grundlook (schlicht, schwarz): Farb-Tokens in `src/index.css` (`--bg`, `--panel-bg`, `--row`, `--line`, `--hover`, `--current`, `--text`, `--muted`, `--win`, `--loss`), alle per `light-dark()` für Hell/Dunkel. Neue Farben als Token anlegen, nicht als Hex-Wert in Komponenten-CSS. Schrift: Geist (`@fontsource-variable/geist`, OFL, lokal gebündelt, kein CDN).

## Bewertungsbalken und Sieg-Animation

- `src/analysis/EvalBar.tsx` neben jedem Brett (abschaltbar). Werte nur vom Backend: in der Wiedergabe aus `GET /api/games/{id}/analysis` (`useAnalysis`), sonst pro Stellung aus `POST /api/evaluate` (`useEvaluation`: 250 ms Pause, Cache pro FEN). Darstellung in `evalBar.ts` mit Tests.
- Ohne Engine im Backend (`503`) bleibt der Balken grau; Stockfish-Pfad steht in `backend/.env` (`STOCKFISH_PATH`).
- Zugbewertung wie Chess.com (`src/analysis/moveQuality.ts`, Abzeichen `QualityBadge.tsx`, Farben `--q-*` in `index.css`): Brilliant !!, Great Move !, Best Move ★, Exzellent, Gut, Theory, Ungenauigkeit ?!, Fehler ?, Miss ✕, Blunder ??. Das Urteil pro Zug kommt vom Backend (`AnalyzedMove.quality`, Zählung `qualityCounts`; Regeln in `backend/analysis/quality.py`), das Web benennt und färbt nur. Buchzüge erkennt das Backend nur mit der Lichess-Eröffnungsliste (`scripts/download-openings.sh` → `backend/data/openings/`). Eigene Symbole und Farben, keine Chess.com-Grafiken (Repo ist öffentlich). `mistakeAt` (`classification.ts`) leitet daraus Ungenauigkeit/Fehler/Patzer für Erklärungen ab; der Coach nutzt dieselben Schwellen. Tabelle mit den Zahlen pro Spieler und „besser war …“ in `AnalysisSummary.tsx`.
- `src/board/WinCelebration.tsx`: Konfetti und Banner bei eigenem Sieg (Wiedergabe, Endstellung) und bei Matt auf dem freien Brett; abschaltbar, respektiert `prefers-reduced-motion`.

## Funktionen

- Brett und PGN-Wiedergabe
- Analyse-Ansicht mit Bewertungskurve und Wendepunkten
- Retry-Modus: an der Fehlerstelle den besseren Zug selbst finden
- Puzzle-Modus mit Rating
- Bot-Spiel mit einstellbarer Stärke (Stockfish, Maia, später eigene Engine)
- Dashboard mit Profil und Daily-Aufgaben

## Puzzle-Besonderheit

Bei Lichess-Puzzles ist der **erste Zug der Lösung der Gegnerzug**, der die Aufgabe auslöst. Das Frontend spielt ihn automatisch (kurz animiert) von der FEN aus ab. Erst danach ist der Spieler dran. Die Brettausrichtung folgt der Seite, die nach diesem Zug am Zug ist.

## Regeln

- Keine Schachlogik selbst schreiben: Legalität über `chess.js`, Bewertungen kommen nur vom Backend.
- Keine Funktion, die laufende Chess.com-Partien liest oder Züge live vorschlägt (Root-Leitplanke 2).
- Tests mit `vitest` für Logik (Puzzle-Ablauf, Retry, Kurvendaten); UI-Komponenten schlank halten.

## Errungenschaften und Eröffnungen

- Reiter „Errungenschaften“ (`src/stats/AchievementsPage.tsx`) ist ein Trophäenraum. Er lädt alle Partien (`useAllGames`, Seiten à 200) und das Spielerprofil (`useProfile`, `GET /api/profile`):
  - Spielerkarte: Schach-Rang aus Trophäenpunkten (Bauer bis König, `rankFor`), Rating-Verlauf, Serien (`records.ts` `overview`). Ergebnisse, Serien, Ratings und Rekorde (höchstes Rating, stärkster besiegter Gegner, schnellstes Matt, längste Partie) kommen aus dem Profil (`results`, `streaks`, `ratingHistory`, `records`); gezählt wird nur noch, was das Profil nicht kennt (Verlustserie, „Größter Coup“, „Schnellster Sieg“ inkl. Aufgabe) und ohne Profil. Errungenschaften und Rating pro Modus brauchen weiter die Partienliste (Daten pro Partie).
  - „Fast geschafft“ (`almostThere`), Rekorde (`records`), 23 Errungenschaften in fünf Gruppen mit Stufen Bronze bis Diamant als Sechseck-Medaillen (`achievements.ts`, Metallfarben als Tokens `--bronze` … `--diamond` in `index.css`); geheime bleiben verdeckt, bis sie freigeschaltet sind.
  - „Wo du Punkte liegen lässt“ = `ProfileInsights` (`src/profile/`, Modus `full`): Genauigkeit als Halbkreis-Anzeige und Balken pro Partie (farbig nach Qualität, Trend als Regressionsgerade `linearTrend`, Ø-Linie, Klick öffnet die Partie), Aufteilung nach Farbe und Modus, beste/schwächste Partie; „Darauf solltest du dich konzentrieren“ (`focusList`: Motiv, teuerste Phase, Zeitnot oder Patzer, je mit Übungsknopf); Phasen als gestapelte Balken (Ungenauigkeit/Fehler/Patzer pro 10 Züge); verpasste Motive mit Tipps (`motifTip`); Zeitnot; Eröffnungen, die laufen, und Baustellen (Varianten zur Familie zusammengefasst). Logik in `insights.ts` mit Tests.
  - Rating pro Chess.com-Modus (Bullet, Blitz, Rapid, Täglich; `ratings.ts`, `RatingSection.tsx`): eigene Wertung aus den Partien, Verlauf als Diagramm, Veränderung und Ø pro Partie für 7 Tage, 30 Tage, 3 Monate, 1 Jahr oder gesamt (Startwert = letzte Partie vor dem Zeitraum).
  - Eröffnungs-Abspieler (`OpeningPlayer.tsx`) in der Theorie-Karte: Buchlinie aus `openingTheory.ts`, fortgesetzt mit der Stockfish-Hauptvariante bis 10 Züge (`useTheoryLine`, kursiv markiert), jeder Zug erklärt aus chess.js-Fakten (`openingMoves.ts`: Entwicklung, Zentrum, Fianchetto, Fesselung, Angriff, Rochade, Schlagen). Ohne handgeschriebene Theorie nimmt die Karte die Buchzüge, die das Backend in den Partien erkannt hat (`Opening.line` mit `book: true`, Lichess-Eröffnungsliste, `bookLineFor` in `openingStats.ts`), sonst bleibt nur der Trainer.
  - Eröffnungstrainer (`OpeningTrainer.tsx`): in der Theorie-Karte („🎯 Trainieren“) und als eigener Abschnitt unter der Tabelle. Katalog aller bekannten Linien (`openingCatalog.ts`: Linien aus `board/openings.ts` und `openingTheory.ts`), fortgesetzt mit Stockfish bis 10 Züge. Farbe wählbar, der Gegner zieht seine Theoriezüge selbst (auch erklärt). Falscher Zug wird zurückgesetzt; Stockfish bewertet ihn gegen den Theoriezug (`judgeWrong`, ähnlich gut / kostet etwas / klarer Nachteil, beste Antwort), dazu die Idee des richtigen Zugs ohne Zielfeld (`openingMoveIdea`). Hinweis: 1× Figur markiert, 2× Pfeil.
  - Spaltenköpfe der Eröffnungstabelle sortieren (`sortOpenings`, `nextSort`): erster Klick aufsteigend, zweiter absteigend; „Siege, Remis, Niederlagen“ nach Punkten. Standard: meistgespielt zuerst.
  - Eine Eröffnungstabelle (Klick auf eine Eröffnung zeigt Idee, Hauptlinie, Pläne und Merksatz aus `openingTheory.ts`, handgeschrieben, Linien per Test auf Legalität geprüft; Klick auf eine Variante zeigt deren Idee) mit Partien, Siegen/Remis/Niederlagen und Gewinnrate, aufklappbar nach Varianten (`openingStats.ts`).
- Eröffnungsnamen: `openingDetail` (`src/games/openingName.ts`) teilt den Chess.com-Namen in Familie, Variante und Schlusszüge; angezeigt über `OpeningLabel`. Das freie Brett erkennt zusätzlich bekannte Varianten (`src/board/openings.ts`, Namen „Familie: Variante“).
- Sobald das Backend ein Spielerprofil liefert (Roadmap A), die Statistik von dort beziehen statt selbst zu zählen.

## Coach-Spiel und automatische Analyse

- Wiedergabe: `useAnalysis` startet beim Öffnen die Partie-Analyse (`POST /api/games/{id}/analysis`), fragt alle 1,5 s den Status ab und zeigt den Fortschritt (`AnalysisProgress.tsx`). Nur im api-Modus.
- Reiter „Freies Brett“ (`src/coach/BoardTab.tsx`): „Gegen den Coach“ oder „Freies Spiel“. Im freien Spiel zeigt „Bester Zug für Weiß/Schwarz“ den Engine-Zug als Pfeil, auch für die Seite, die nicht am Zug ist (`sideToMove.ts` gibt ihr den Zug). „Frei ziehen“ schaltet die Regeln ab: jede Figur darf überall hin, danach ist die andere Farbe am Zug (`freeMove.ts`, Rochaderechte werden angepasst, Könige nicht schlagbar, Bauer auf der letzten Reihe wird Dame). Stellungen, die keine Engine lesen kann (Seite nicht am Zug im Schach, mehr als zwei Schachgebote), erklärt `engineProblem` statt sie ans Backend zu schicken. Im Coach-Spiel gilt dasselbe Drei-Spalten-Layout wie in der Wiedergabe: Chat bzw. Nachbesprechung links, Züge rechts. Der Coach (`CoachGame.tsx`) holt Bewertung und besten Zug über `evaluatePosition` (`src/analysis/evaluate.ts`, gemeinsamer Cache mit dem Balken), bewertet jeden Zug (Schwellen 5/10/15 aus `docs/analysis-notes.md`), verrät aber **während der Partie nichts**: nur Sprüche (`ROASTS`) und Small Talk, kein Bewertungsbalken. Tipps nur auf Knopfdruck (Figur, dann Pfeil). Premoves (Einstellung `premoves`, Standard an): während der Coach überlegt, lässt sich ein Zug vormerken (grau markiert); chessground spielt ihn, sobald man dran ist und er legal ist (`premove`-Prop von `ChessBoard`). Neue Partie, Zurücknehmen und Aufgeben verwerfen ihn (`premoveReset`), Klick daneben auch. Mit ⏮ ◀ ▶ ⏭ (und den Pfeiltasten) lassen sich frühere Stellungen ansehen, ohne etwas zurückzunehmen; jeder neue Zug springt zurück zur Partie. **Nach der Partie** (Matt, Remis, Aufgabe) die Nachbesprechung (`review.ts`, `CoachReview.tsx`): die schlimmsten Fehler mit längeren Engine-Linien erklärt, Muster und Merksatz (`lessonFor`, `LESSONS` in `explain.ts`), Stellung auf dem Brett mit rotem (gespielt) und grünem (besser) Pfeil.
- Drei Reiter im „Freien Brett“: „Coach“, „Bots“, „Freies Spiel“ (`BoardTab.tsx`, `CoachGame` mit `variant`). Der Coach hat keinen Regler: er spielt 100 über deiner aktuellen Chess.com-Wertung (`coachEloFor`, aus dem Profil über `useMyRating`), ohne Wertung 400. Die Engine ist nicht wählbar: gesendet wird immer `auto` (Maia in ihrem Bereich, sonst Stockfish). Die Einstellungen scrollen im Panel, „Partie starten“ bleibt unten sichtbar.
- Im Reiter „Bots“ sind die Gegner Bots mit Namen, Gesicht (Emoji) und Geschichte (`src/coach/bots.ts`, selbst ausgedacht, keine Chess.com-Bots): einer pro 100 Elo von 100 bis 3000 und „Stockfish“ mit voller Stärke (3200). Die Auswahl setzt nur die Stärke (Einstellung `coachElo`, alte Werte rasten mit `botFor` auf den nächsten Bot ein); Begrüßung und Name in der Spielerleiste kommen vom Bot. Der Zug des Coachs kommt vom Backend (`POST /api/bot/move` mit FEN und Elo, `src/coach/botMove.ts`). Stärke 100 bis 3200 (`ELO_MAX` in `coach.ts`): ab 1320 Elo spielt Stockfish mit begrenzter Spielstärke, 3200 heißt „Volle Stärke“ (Stockfish ohne Begrenzung), darunter wählt das Backend abgeschwächt aus mehreren Engine-Zügen und spielt unten zusätzlich ab und zu einen beliebigen Zug. Gegner wählbar (Einstellung `coachEngine`: Automatisch, Maia, Stockfish, Eigene Engine; `src/coach/botEngines.ts`): Maia spielt menschliche Züge bis etwa 1725 Elo (ausgelost nach den Wahrscheinlichkeiten des Netzes, unter ≈ 515 mit zusätzlichen Patzern), „Automatisch“ nimmt sie in ihrem Bereich, sonst Stockfish. Welche Engines laufen, sagt `GET /api/bot/engines`; Maia braucht `LC0_PATH` in `backend/.env` (`scripts/download-maia.sh`), sonst ist der Knopf ausgegraut. „Eigene Engine“ ist die Rust-Engine aus `engine/` (braucht `OWN_ENGINE_PATH`, „Automatisch“ wählt sie nie; Stärke über die Suchtiefe, gemessen bis etwa 1770 Elo, darüber spielt sie mit voller Stärke).

## Erklärungen und Sprachausgabe

- `src/explain/explain.ts`: `explainMistake` erklärt in zwei, drei kurzen Sätzen im Stil des Chess.com Game Review (Du-Form, aktiv: „Das stellt deine Dame ein: …“, „Qxh8 nimmt zwar den Turm, aber nach …Rxh8 ist deine Dame weg.“, „Nc7+ ist eine Gabel gegen König und Turm“), was am gespielten Zug schiefgeht und was der beste Zug erreicht. Keine Bewertungszahlen im Text, dafür gibt es den Balken. Für jeden anderen Zug sagt `explainGoodMove`, was er tut (Matt, Gabel, zurückschlagen, ungedeckte Figur, Abtausch, Schach, aus dem Schach, Figur in Sicherheit, decken, angreifen, Entwicklung, offene Linie, Luft, Freibauer, Zentrum), bei „Gut“/„Exzellent“ dazu den genaueren Zug, bei „Great Move“, ob es nur einen guten Zug gab. Inhalt nur aus Stockfish-Linien und den Motiven des Backends (`missedMotifs`); chess.js spielt sie nach und liest Material, Matt, hängende Figuren und Gabeln ab (Gabel nur, wenn die angreifende Figur nicht einfach geschlagen wird). Material wird nur behauptet, wenn auch die Bewertung um mindestens 40 % davon fällt (Linien enden manchmal mitten im Abtausch). Das Backend kann Züge auch mit einem Sprachmodell erklären (`POST /api/games/{gameId}/moves/{ply}/explanation`, Claude oder lokal Ollama mit `gemma3:4b`, Einstellung in `backend/.env`); `503` = kein Modell eingerichtet, dann diese Textbausteine. Gefragt wird nur auf Knopfdruck (Entscheidung #130): Einstellung `llmExplain` (Standard aus), dann zeigt `ModelExplanation.tsx` bei Fehlern in der Wiedergabe und im Retry-Modus „🤖 Ausführlicher erklären“. Der Modelltext steht unter dem eigenen, mit Quelle „KI (Claude · Modell)“, und wird vorgelesen. `useLlmExplanation` (`src/explain/llmExplanation.ts`) cacht pro Zug, Fehler werden nicht gemerkt.
- Wiedergabe: `fromAnalysis.ts` nimmt die Linien aus der Partie-Analyse (`lines` eines Zugs = Stellung davor). Coach: `engineLine.ts` baut kurze Linien aus mehreren `POST /api/evaluate` (der Endpunkt liefert keine Hauptvariante).
- `speech.ts`: Vorlesen mit natürlicher Stimme: Piper (`@mintplex-labs/piper-tts-web`, MIT) lokal im Browser (`piperVoice.ts`). Fünf Stimmen zur Wahl (Einstellung `coachVoice`, `voices.ts`): Thorsten (Standard, CC0) und Karlsson männlich, Kerstin (CC0), Eva und Ramona weiblich; Karlsson, Eva und Ramona stammen aus dem M-AILABS-Datensatz, Lizenz vor einer Veröffentlichung prüfen. Pavoque bewusst nicht (CC BY-NC-SA). Die Bibliothek hält nur eine Sitzung, ein Stimmwechsel lädt neu; Auswahl spielt eine Probe. Jedes Modell (bis ~63 MB) lädt einmal von Hugging Face und bleibt im OPFS des Browsers; ONNX-Runtime und Phonemizer bündelt Vite aus `node_modules` (kein CDN, `optimizeDeps.exclude` in `vite.config.ts`). Satzweise erzeugt und abgespielt; schlägt Piper fehl, Browser-Stimme. Notation wird in Worte übersetzt (`toSpeech`). Einstellung `speech`, 🔊-Knopf an jeder Erklärung. Lautstärke `speechVolume` (0–300 %): Wiedergabe über Web Audio, auf den Spitzenpegel normalisiert, darüber ein Kompressor statt Übersteuern; „Probe hören“ in den Einstellungen. Der AudioContext wird beim ersten Klick/Tastendruck freigegeben; bis dahin spielt ein normales <audio>-Element. Vorgelesen werden Urteil und Erklärung eines Zugs, der Merksatz nur angezeigt (automatisch bei jedem Zug, sobald man 0,7 s darauf stehen bleibt; dazu 🔊), im Coach nach der Partie Zusammenfassung und jeder Fehler (`reviewSpeech`). Im Dev-Modus loggt die Konsole jeden Satz (`[speech]`).
- Begriffe: Oberfläche deutsch, gängige Schachbegriffe englisch wie bei Chess.com (Blunder, Miss, Theory, Best Move, Great Move, Brilliant, Checkmate, Mate in N). Die Vorlesestimme spricht sie über `ENGLISH_SOUNDS` in `speech.ts` lautmalerisch aus.
- Ton: der Coach stichelt freundlich (`ROASTS`, `coachSays` in `coach.ts`, zufällige Varianten); auch eigene Fehler in der Wiedergabe bekommen einen Spruch.

## Bewertungskurve

- `src/analysis/EvalCurve.tsx` unter dem Wiedergabe-Brett: Gewinnchance von Weiß pro Halbzug (hell = Weiß, dunkel = Schwarz), Klick springt zur Stellung. Wendepunkte (?! ? ??) als farbige Punkte. Daten in `evalCurve.ts` mit Tests, nur aus der Partie-Analyse.
- Bester Zug der gezeigten Stellung als grüner Pfeil im Brett (steht in der Analyse beim nächsten Zug), Einstellung `showBestMove`.

## Retry-Modus

- In der Wiedergabe „🔁 Fehler nachspielen (n)“ (linke Spalte, sobald die Analyse fertig ist): alle eigenen Ungenauigkeiten, Fehler, Verpasst und Patzer (`retrySpots` in `src/analysis/retry.ts`, Qualität aus `moveQuality.ts`), Start an der gezeigten Stelle. Brett aus eigener Sicht, Bewertungsbalken aus, damit er nichts verrät.
- Jeder Versuch wird nur aus Stockfish-Zahlen beurteilt (`judgeTry`): Zug aus den MultiPV-Linien der Analyse, sonst `evaluatePosition` der Stellung danach. Höchstens 5 Prozentpunkte Gewinnchance unter dem besten Zug = gelöst („Gut“ wie Chess.com); sonst „besser als in der Partie“, „wie in der Partie“ oder „hilft nicht“, roter Pfeil, Stellung wird zurückgesetzt. Unbegrenzte Versuche, Tipp (Figur, dann Pfeil), „Lösung“. Zustand in `useRetry.ts`, Anzeige `RetryPanel.tsx`.

## Puzzles

- Reiter „Puzzles“ (`src/puzzles/PuzzlePage.tsx`): `GET /api/puzzles/next` (Training „Gemischt“, „Eigene Fehler“ = `source=own-game`, sonst `theme`), Gegnerzug nach 0,7 s automatisch, jeder eigene Zug geht an `POST /api/puzzles/{id}/attempt` (alle eigenen Züge bisher). Das Backend entscheidet weiter/gelöst/verfehlt. Bei verfehlt roter Pfeil, der Zug wird zurückgenommen und der Spieler hat unbegrenzt weitere Versuche (nur der erste abgeschlossene Versuch zählt im Backend fürs Rating). Hinweis-Knopf: 1× markiert die Figur, 2× zeigt den Zug als Pfeil (Lösung aus dem Backend, sonst bester Zug aus `evaluatePosition`). Konfetti nur ohne Hilfe. Schwierigkeit als grobe Chess.com-Schätzung (`chesscomEstimate`, Stützwerte als Faustregel, nicht offiziell) neben dem Lichess-Wert. Rating aus `GET /api/puzzles/rating`.
- Ablauf ohne UI in `puzzle.ts` (mit Tests), Themennamen deutsch (`themeLabels`).
- Puzzle-Statistik kommt aus dem Backend-Verlauf (`GET /api/puzzles/history`, `usePuzzleLog` in `puzzleHistory.ts`, alle Seiten, älteste zuerst). Alte Einträge ohne Hinweis-/Fehlerzahl gelten als sauber, wenn sie der gewertete erste Versuch waren; ohne Zeit fehlen sie in der Ø-Zeit. `PuzzlePage` schreibt zusätzlich jedes abgeschlossene Puzzle in `localStorage` (`chess-coach.puzzles.v1`, `puzzleLog.ts`); das gilt nur, wenn das Backend nicht antwortet. Auswertung in `puzzleStats.ts` (mit Tests): Übersicht, Rating-Verlauf, Motive, Schwierigkeit relativ zum Rating, 11 Puzzle-Errungenschaften (Gruppe „Puzzles“, eine geheime). Anzeige `PuzzleStats.tsx` im Reiter „Errungenschaften“: Kacheln, Balken pro Puzzle (Höhe = Schwierigkeit, Farbe = Ergebnis) mit Rating-Linie und Trend, Motive mit „Üben“. Ratings immer auf Chess.com-Skala (`chesscomEstimate`).
- Achtung: chessground bindet Maus-Ereignisse nur, wenn das Brett beim Erzeugen interaktiv ist. Darum bekommt das Brett während des Gegnerzugs eine leere `dests`-Map statt `undefined`.

## Liga

- Reiter „Liga“ (`src/league/`): sieben Ligen nach Figuren (Bauer bis König, dann Legende), jede mit 7 Stationen zu je 10 Puzzles; das zehnte ist der Endgegner. Wer alle Stationen schafft, steigt auf. Beim ersten Besuch bestimmt das Puzzle-Rating die Startliga.
- Das Puzzle steht im Vordergrund: großes Brett (`LeagueBoard.tsx`), der Marsch (`march/`, Canvas) läuft klein daneben, und das nächste Puzzle wartet nie auf eine Animation.
- Die 490 Puzzles liegen fest in `src/league/puzzles/*.json` (Lichess, CC0), ausgewählt mit `node scripts/gen-league-puzzles.mjs <chess-coach.db>`; nicht von Hand ändern. Züge werden im Browser gegen die mitgelieferte Lösung geprüft, jedes andere Matt zählt auch.
- Gefühl auf dem Brett: `BoardStage.tsx` legt den Schein (wächst mit der Serie) hinter und `boardFx.ts` (Canvas, fängt keine Klicks) die Treffer über das Brett. Geschlagene Figuren und der mattgesetzte König zerspringen. Nichts davon hält das Spiel auf. Brett und Seite nehmen die Farbe der Liga an (`--league`).
- Bosse (`bosses.ts`): einer pro Station mit Name und Sprüchen, selbst ausgedacht. Ein Gegner braucht immer nur einen Treffer. Wer den Boss sofort und in `koSeconds` löst, gewinnt per K.O. und bekommt eine Krone.
- Duell (`DuelRun.tsx`) und Puzzle-Sturm (`StormRun.tsx`), Regeln in `arena.ts`: Rennen gegen einen Bot bis zehn (Zeiten berechnet) bzw. drei Minuten mit Zeitbonus für Serien. Eigene 1050 Puzzles in `src/league/arena/*.json` (`node scripts/gen-arena-puzzles.mjs <chess-coach.db>`). Beides geht bewusst nicht ans Backend, weil Puzzles auf Zeit das Rating verfälschen; Punkte gibt es nur für die Wochentabelle.
- Aufstieg (`Ascension.tsx`): Vollbild, nur wenn kein Puzzle läuft.
- Versuche in den Stationen gehen zusätzlich an `POST /api/puzzles/{id}/attempt` (`report.ts`), damit Rating und Verlauf stimmen. Ohne Backend läuft die Liga weiter.
- Fortschritt in `localStorage` (`chess-coach.league.v1`, `progress.ts`): Sterne (3 ohne Fehler und Tipps, 2 bis zehn, sonst 1), Punkte, Serien, Pokale. Wochentabelle (`weekly.ts`, Montag bis Sonntag) gegen neun Bots aus `bots.ts`, deren Punkte berechnet sind; das steht so auch in der Oberfläche.

## Heute (Dashboard)

- Reiter „Heute“ (`src/dashboard/DashboardPage.tsx`) ist die Startseite, ganz links. Tagesplan aus `GET /api/daily` (`useDaily`): ein eigener Ring pro Aufgabe, ineinander wie Aktivitätsringe, jeder beginnt oben (`DayRing`, Farben `TASK_COLOR`), je Aufgabe Balken und „Starten“. Darunter `ProfileInsights` im Modus `summary` (Genauigkeit und Fokus). Logik in `daily.ts` mit Tests.
- „Starten“/„Üben“ öffnet die Puzzles mit passendem Training (`PuzzlePage` Prop `start`, `trainingOptions`/`trainingFor` in `puzzle.ts`; Motive ohne eigenen Knopf bekommen einen).

## Offene Backend-Anbindungen (Endpunkte fertig, Fixtures in `contracts/fixtures/`)

- Puzzles lokal: `scripts/download-puzzles.sh`, dann in `backend/` `uv run python -m puzzles.lichess --limit 50000`.
