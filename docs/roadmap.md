# Roadmap

> Lebendes Dokument, darf jederzeit angepasst werden (per PR, Leandro gibt frei).
> **Ablauf für Claude:** Nimm die erste offene Aufgabe (`[ ]`) deiner Person in der **aktuellen Phase**. Ist sie blockiert (siehe „braucht“), nimm die nächste. Abhaken (`[x]`) passiert im PR, der die Aufgabe erledigt. Diese Datei ist geteilt: Claude hakt nur Aufgaben der eigenen Person ab und ändert sonst nichts daran.
>
> Kennungen: **A** = Leandro (`backend/`), **B** = Justin (`web/`), **AB** = gemeinsam, **E** = Engine (Besitzer offen).

**Aktuelle Phase: 3** (Backend ist bis Phase 4 fertig; A arbeitet als Nächstes an Phase 5)

---

## Phase 0 – Gerüst und Vertrag v1 (gemeinsam)

- [x] AB: CLAUDE.md-Dateien und `docs/` anlegen
- [x] AB: `CODEOWNERS`, `README.md`, `.gitignore`
- [x] AB: `contracts/openapi.json` Entwurf v1 (Partien, Analyse, Puzzles)
- [x] AB: `contracts/fixtures/`: Beispiel-PGN + passende Analyse-JSON + Puzzle-JSON
- [x] AB: CI-Gerüst pro Ordner (`.github/workflows/`)
- [x] AB: Download-Skripte in `scripts/` (Puzzle-DB, Stockfish, Maia) mit geprüften Quellen
- [x] AB: Justins GitHub-Handle in `README.md` eintragen
- [x] AB: Branch-Protection auf GitHub einrichten (manuell, siehe README) – Ruleset „PRs“ aktiv; Pflicht-Checks nach dem CI-Umbau eintragen
- [x] AB: Vertrag v1 gemeinsam reviewen und mergen → **Phase 1 beginnt**

## Phase 1 – Import und Wiedergabe

**A – Backend**
- [x] A: Python-Projekt in `backend/` anlegen (`uv`, `ruff`, `pytest`, FastAPI-Grundgerüst, Health-Endpunkt)
- [x] A: ORM festlegen (SQLAlchemy oder SQLModel) und in `docs/decisions.md` eintragen
- [x] A: DB-Schema für Spieler, Partien, Importläufe
- [x] A: Chess.com-Importer: Archivliste holen, Monate nacheinander laden, lokal cachen, User-Agent setzen
- [x] A: PGN parsen (`python-chess`), Uhrzeiten pro Zug extrahieren, speichern
- [x] A: Endpunkte laut Vertrag: Import anstoßen, Partienliste, Partiedetails
- [x] A: `openapi.json` aus FastAPI generieren und mit dem Vertrag abgleichen (Abweichungen als Vertrags-PR)

**B – Web**
> Stand Web: Die Branches bauen aufeinander auf (`b/gen-api` → `b/board` → `b/data-layer` → `b/game-list` → `b/board-layout` → `b/pgn-replay` → `b/settings` → `b/eval-bar`) und werden der Reihe nach als PR gemergt.

- [x] B: React + Vite + TS-Projekt in `web/` (`pnpm`, `eslint`, `prettier`, `vitest`) – PR #4, gemergt
- [x] B: `gen:api`-Skript: Typen aus `contracts/openapi.json` (openapi-typescript) – PR #15
- [x] B: Datenschicht mit Umschalter Fixtures ↔ echte API (Env-Variable) – `b/data-layer`
- [x] B: Brett-Komponente mit `chessground` + `chess.js` – PR #16
- [x] B: Partienliste (aus Fixture, im api-Modus aus dem Backend), mit Eröffnungsnamen und Bilanz – `b/game-list`
- [x] B: PGN-Wiedergabe: vor/zurück, Tastatur, Zugliste, Uhrzeiten anzeigen – `b/pgn-replay`

Zusätzlich erledigt (nicht geplant):
- [x] B: Freies Brett im chess.com-Stil: Spielerleisten, geschlagene Figuren, Panel rechts, Eröffnung erkennen – `b/board-layout`
- [x] B: Automatischer Import fertiger Chess.com-Partien (beim Start, alle paar Minuten, bei Fensterfokus) – `b/board-layout`
- [x] B: Einstellungs-Tab: Brett-Designs, Figurenstil, Koordinaten, Animation, Notation, Hell/Dunkel, Akzentfarbe, Chess.com-Name, Import-Intervall – `b/settings`

## Phase 2 – Analyse (erster täglich nutzbarer Stand)

**A – Backend**
- [x] A: Formeln und Schwellen in `docs/analysis-notes.md` gegen die Lichess-Quelle prüfen und festschreiben
- [x] A: Stockfish-Worker (UCI über `python-chess`), Einstellungen konfigurierbar, Pfad aus `.env`
- [x] A: Bewertungs-Cache pro FEN + Einstellungen
- [x] A: Hintergrundjob mit Status (wartend, läuft, fertig, Fehler)
- [x] A: Klassifikation (Ungenauigkeit, Fehler, Patzer) und Genauigkeit pro Partie
- [x] A: Wendepunkte (3–5 pro Partie)
- [x] A: Endpunkte laut Vertrag: Analysestatus, Analyseergebnis, dazu `POST /api/evaluate` für Einzelstellungen (Issue #17)

**B – Web**
- [x] B: Analyse-Ansicht: Zugliste mit Klassifikations-Symbolen (aus Fixture) – `b/analysis-view`, mit echten Daten; dazu Genauigkeit und Fehlerzahl pro Spieler
- [x] B: Bewertungskurve, Klick springt zur Stellung – `b/eval-curve`
- [x] B: Wendepunkte hervorheben, bester Zug als Pfeil – `b/eval-curve`: farbige Punkte auf der Kurve, grüner Pfeil im Brett (abschaltbar)
- [x] B: Analysestatus anzeigen und abfragen (Polling) – PR #36: startet die Analyse beim Öffnen einer Partie, Fortschritt „x / y Züge“
- [x] B: Bewertungsbalken wie auf chess.com neben jedem Brett, in den Einstellungen abschaltbar – `b/eval-bar`. Zeigt echte Werte, sobald das Backend sie liefert (Partie-Analyse + Stellungsbewertung, siehe Issue #17)

**AB – Sync**
- [x] AB: Erste Integration: echte Analyse im Frontend, Fixtures bei Bedarf nachziehen – läuft im api-Modus (PR #36), seit #44 analysiert das Backend neue Partien nach dem Import selbst

## Phase 3 – Puzzles (grob)

- [x] A: Lichess-Puzzle-CSV importieren (Skript lädt, Backend liest ein), Themen-Index
- [x] A: Puzzle-Endpunkte: nächste Aufgabe, Lösung prüfen, Rating-Update (Glicko-2, Start aus dem Chess.com-Rating)
- [x] B: Puzzle-Modus: erster Lösungszug automatisch (Gegnerzug), Eingabe prüfen, Rating anzeigen – PR #58, dazu unbegrenzte Versuche, zweistufiger Hinweis, Chess.com-Schätzung pro Puzzle

## Phase 4 – Profil und Bots (grob, Vertrag v2)

- [x] A: Motiv-Tags, Spielphase, Zeitnot-Auswertung
- [x] A: Spielerprofil aggregieren und per API liefern
- [x] B: Bot-Spiel: Stockfish mit Stärkeregler – der Coach zieht über `POST /api/bot/move` (PR #53), Stärke in den Einstellungen
- [x] B: Bot-Spiel: Maia-Stufen auswählbar – Gegnerwahl Automatisch/Maia/Stockfish im Coach (`b/maia-bots`)
- [x] AB: Vertrag v2 – PR #35 (Profil, Analyse-Tags), Web-Seite PR #39, ergänzt um Bot-Zug und `pv` (PR #45)

Zusätzlich erledigt (nicht geplant):
- [x] B: Coach-Spiel mit Nachbesprechung nach der Partie (PR #43)
- [x] B: Flüssige Wiedergabe: Sprachausgabe im Web Worker, Stellungen vorberechnet (PR #54)
- [x] B: Sieben wählbare Seitenhintergründe (PR #55)
- [x] B: Errungenschaften als Trophäenraum mit Profil-Schwächen, Rating pro Modus und Eröffnungstheorie (PR #56)
- [x] B: Bauernumwandlung mit Figurenwahl direkt auf dem Brett, in allen Modi (PR #58)

## Phase 5 – Daily, Retry, Erklärungen (grob)

- [x] A: Daily-Aufgaben, eigene Patzer als Puzzles mit Spaced Repetition – `GET /api/daily`, Puzzles `own-game` mit Leitner-Wiederholung
- [x] A: Erklärungsschicht (Modell vorher festlegen, siehe `docs/decisions.md`) – `POST /api/games/{id}/moves/{ply}/explanation`, Claude oder Ollama
- [x] B: Dashboard mit Profil und Daily-Aufgaben – Reiter „Heute“ (`b/dashboard`): Tagesplan mit Start-Knöpfen ins passende Puzzle-Training, Kurzprofil
- [x] B: Retry-Modus an Fehlerstellen – „Fehler nachspielen“ in der Wiedergabe (`b/retry-mode`)

Zusätzlich erledigt (nicht geplant):
- [x] B: Zugbewertung wie Chess.com (Brillant bis Patzer), Erklärungen mit Engine-Linien, Vorlesen mit natürlicher Stimme (Piper, lokal) – PR #65, #68
- [x] B: Eigene Figurensätze, Wiedergabe und Coach-Spiel in drei Spalten, frühere Stellungen gegen den Coach ansehen, „Frei ziehen“ auf dem freien Brett – PR #66, #67, #69–#72
- [x] B: Eröffnungs-Abspieler mit Erklärung jedes Zugs (PR #74) und Eröffnungstrainer für alle bekannten Linien (PR #76)
- [x] B: Sortierbare Eröffnungstabelle, Genauigkeit als Balken mit Trendlinie (PR #77)
- [x] B: Puzzle-Statistik und elf Puzzle-Errungenschaften (PR #78)
- [x] B: Spieler aus den importierten Partien erkennen (Vercel zeigte sonst keine eigenen Partien), Tagesringe pro Aufgabe (PR #92)
- [x] B: Brett-Klicks nach Layout-Verschiebung, Begrüßung des Coachs wird vorgelesen (PR #94)
- [x] B: Erklärungen per Sprachmodell (Claude/Ollama) in Wiedergabe und Retry-Modus, eigene Texte als Ersatz (PR #99)
- [x] B: Errungenschaften: Ergebnisse, Serien, Ratings und Rekorde aus dem Spielerprofil, neue Rekorde „Stärkster besiegter Gegner“ und „Schnellstes Matt“ (`b/profile-stats`)
- [x] B: Logo und Name oben links führen zur Startseite (`b/home-link`)

## Phase 6 – Eigene Engine einbinden

- [x] A: Eigene Engine als UCI-Gegner im Backend konfigurierbar (`OWN_ENGINE_PATH`, Gegner „Eigene Engine“; Stärke über Suchtiefe, die Stufen sind nicht kalibriert) (#119)
- [x] B: Eigene Engine im Bot-Menü auswählbar (mit #119 erledigt, von Leandro)

---

## Engine-Strang (unabhängig, Besitzer: Leandro)

Kann parallel laufen, sobald ein Besitzer feststeht (`docs/decisions.md`). Empfohlen frühestens nach Phase 2. Nur eine Person arbeitet daran, die andere reviewt.

- [x] E: Cargo-Projekt in `engine/`, `rustfmt`, `clippy`, CI-Job
- [x] E: Brettdarstellung und FEN-Parser
- [x] E: Legale Zuggenerierung, Perft-Tests grün
- [x] E: UCI-Grundgerüst (`uci`, `isready`, `position`, `go`, `stop`, `quit`)
- [x] E: Alpha-Beta mit Quiescence-Suche, einfache Bewertung (Material + Feldtabellen)
- [x] E: Iterative Deepening, Zeitmanagement, Zugsortierung, Transposition Table (#117, #118)
- [x] E: Matches gegen gedrosseltes Stockfish, Elo-Schätzung dokumentieren (Workflow `engine-match`, #120; Ergebnisse in `engine/CLAUDE.md`)
