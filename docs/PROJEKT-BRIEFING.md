# Projekt-Briefing für Claude Code: Chess Coach

> Diese Datei ist ein Briefing für Claude Code. Lies sie vollständig. Danach erzeugst du die Projektdateien, die unter "Dein Auftrag" aufgelistet sind, vor allem die `CLAUDE.md`-Dateien für beide Entwickler. Dieses Briefing selbst ist keine `CLAUDE.md`. Nach der Einrichtung kann es in `docs/` verschoben werden.

## 1. Projekt in einem Satz

Ein persönlicher, lokaler Schach-Coach, den zwei Entwickler für den eigenen täglichen Gebrauch bauen: eigene Partien von Chess.com importieren, mit Stockfish analysieren, Fehler erkennen, daraus ein Spielerprofil ableiten und Training anbieten (Taktikaufgaben, Daily-Aufgaben, Partieanalyse, Spiel gegen Bots). Eine selbstgebaute Schach-Engine kommt als eigenständiges Lernmodul dazu.

Es ist ein langfristiges Hobbyprojekt ohne Zeitdruck. Ziel ist etwas, das beide wirklich benutzen. Es wird zunächst nur privat genutzt, nicht veröffentlicht.

## 2. Team und Arbeitsweise

- Zwei Entwickler, jeder mit eigenem Claude-Code-Account (Claude Pro). Im Folgenden **Person A** (Daten & Analyse) und **Person B** (Spielen & Trainieren). Die echten Namen und GitHub-Handles trägt der Nutzer später selbst ein (Platzhalter in `CODEOWNERS` und `README.md` lassen).
- Ein gemeinsames GitHub-Repo (Monorepo). SSH-Keys und Klonen erledigen die Entwickler selbst.
- Beide Claude-Code-Instanzen arbeiten parallel. Deshalb gilt: **jede Person und jede Instanz arbeitet nur im eigenen Verzeichnis** (siehe Abschnitt 6).
- Beide Entwickler sollen den Code verstehen, den Claude erzeugt. Erkläre Entscheidungen kurz und halte Änderungen klein und nachvollziehbar.
- Sprache: Gespräche und Dokumentation auf Deutsch. Code, Bezeichner, Commit-Messages und Kommentare auf Englisch.

## 3. Tech-Stack (Annahmen, siehe Abschnitt 11 für offene Punkte)

| Bereich | Wahl |
|---|---|
| Backend | Python 3.12+, FastAPI, `python-chess`, SQLite (SQLAlchemy oder SQLModel), Paketverwaltung mit `uv` |
| Frontend | TypeScript, React oder Svelte (Vite), `chessground` (Brett), `chess.js` (Regeln) |
| Analyse-Engine | Stockfish als externer Prozess über UCI |
| Menschliche Bots | Maia (Lc0 mit Maia-Gewichten) über UCI |
| Eigene Engine | Rust, spricht ausschließlich UCI |
| Tests | `pytest` (Backend), `vitest` (Frontend), `cargo test` (Engine) |
| Lint/Format | `ruff` (Python), `eslint` + `prettier` (Web), `rustfmt` + `clippy` (Engine) |
| CI | GitHub Actions, pro Ordner eigener Job |

Das Projekt läuft **lokal** auf den Rechnern der Entwickler. Es gibt keinen Cloud-Betrieb und keine Nutzerverwaltung.

## 4. Fachlicher Kern

### Datenquellen
- **Chess.com Published-Data API** (öffentlich, kostenlos, nur lesend): Monatsarchive pro Spieler mit PGN, Zeitkontrolle, Ergebnis und Ratings. Archive nacheinander abrufen (nicht parallel), aussagekräftigen User-Agent setzen, alles lokal cachen. Es gibt keine Schreib-API.
- **Lichess Puzzle-Datenbank** (CC0, CSV): enthält Startstellung (FEN), Lösungszüge, Rating und Themen-Tags. Wichtig: Der erste Zug der Lösung ist der Zug des Gegners, der die Aufgabe auslöst. Das Frontend spielt ihn automatisch ab, bevor der Spieler dran ist.
- **Lichess Opening Explorer** und **Tablebase** (per API) sowie die Lichess-Eröffnungsliste (CC0) für Eröffnungsnamen.
- Optional später: aggregierter Eröffnungsbaum aus Lichess-Monatsdumps. Dafür werden Dumps gestreamt, aggregiert und danach verworfen. Rohpartien werden nicht dauerhaft gespeichert.

### Analyse-Pipeline (Backend)
1. **Bewertung:** Jede Stellung einer Partie mit Stockfish bewerten (feste Tiefe oder Knotenzahl, `MultiPV` 2–3). Ergebnisse pro Stellung (FEN + Einstellungen) in der Datenbank cachen, damit nichts doppelt berechnet wird. Läuft als Hintergrundjob.
2. **Klassifikation:** Zugqualität über den Verlust an Gewinnwahrscheinlichkeit bestimmen (Umrechnung der Centipawns über eine logistische Kurve), nicht über rohe Centipawns. Stufen: Ungenauigkeit, Fehler, Patzer. Genauigkeitswert pro Partie. Die konkreten Formeln und Schwellen vor der Festlegung in der Lichess-Dokumentation prüfen.
3. **Tagging:** Spielphase, Taktikmotiv (Gabel, Fesselung, Abzug, Mattmotive usw.; `lichess-puzzler` als Vorlage), übersehene Taktik, Abweichung vom Eröffnungsbaum, Zeitverbrauch pro Zug (die Chess.com-PGNs enthalten Uhrzeiten).
4. **Kritische Momente:** Pro Partie die 3–5 Wendepunkte herausfiltern, dazu eine Bewertungskurve.
5. **Spielerprofil:** Über viele Partien aggregieren (Fehlerquote nach Phase, häufige Motive, schwache Eröffnungen, Zeitnotverhalten, Entwicklung der Genauigkeit).
6. **Training:** Daily-Aufgaben aus dem Profil, eigene Patzer als Puzzles mit Spaced Repetition, Taktikquiz mit Rating-System (Glicko oder ähnlich).
7. **Erklärungsschicht (zuletzt):** Ein Sprachmodell formuliert in Worten, was die Engine gefunden hat.

### Frontend
Brett, Partie-Wiedergabe mit Bewertungskurve, Analyse-Ansicht mit Wendepunkten, Retry-Modus (an der Fehlerstelle den besseren Zug selbst finden), Puzzle-Modus mit Rating, Bot-Spiel mit einstellbarer Stärke, Dashboard mit Profil und Daily-Aufgaben.

### Engines
- Stockfish: Analyse und stärkeregulierbarer Gegner (`UCI_LimitStrength`, `UCI_Elo`, `Skill Level`).
- Maia: menschlich wirkender Gegner auf bestimmtem Niveau.
- Eigene Engine (`engine/`): Lernprojekt und zusätzlicher Gegner. Sie wird nicht für die Analyse verwendet. Alle Engines sind über UCI austauschbar.

## 5. Fachliche Leitplanken (verbindlich)

1. **Stockfish liefert die Wahrheit, das Sprachmodell erklärt nur.** Das Sprachmodell darf nie selbst Züge oder Bewertungen berechnen. Es bekommt strukturierte Fakten (Stellung, gespielter Zug, bester Zug, Bewertungsunterschied, Hauptvariante, Motiv-Tag). Jeder im Text genannte Zug muss gegen die Engine-Linien und die Regeln geprüft werden (legal und in den Linien enthalten).
2. **Kein Cheating-Werkzeug.** Die App analysiert nur abgeschlossene Partien und trainiert auf einem eigenen Brett. Sie greift nicht in laufende Chess.com-Partien ein und liest keine laufenden Partien aus (z. B. kein Overlay, das live Züge vorschlägt). Das verstößt gegen das Fair-Play-Regelwerk von Chess.com.
3. **Lizenzen:** Stockfish und Maia stehen unter GPL. Solange das Projekt privat bleibt, ist das unkritisch. Wird es später veröffentlicht, muss die Lizenz geprüft werden. Lichess-Daten sind CC0. Für Sammlungen wie Caissabase ist die Weitergabe rechtlich unklar, sie bleiben nur lokal und werden nicht ins Repo eingecheckt.
4. **Keine großen Datendateien im Repo:** Puzzle-CSV, Partiearchive, Engine-Binaries und Netzgewichte kommen in `.gitignore` und werden per Skript heruntergeladen (`scripts/`).
5. **Keine Secrets im Repo.** API-Keys (falls später für die Erklärungsschicht nötig) liegen in `.env`, nicht im Git.

## 6. Repo-Struktur und Zuständigkeiten

```
chess-coach/
├── CLAUDE.md              # gemeinsame Regeln, kurz halten
├── README.md              # Setup und Workflow für Menschen
├── CODEOWNERS
├── .gitignore
├── docs/
├── scripts/               # Download-Skripte (Puzzle-DB, Stockfish, Maia)
├── contracts/             # Schnittstellen, Änderungen nur per PR mit Freigabe beider
│   ├── openapi.json       # wird aus dem Backend generiert
│   └── fixtures/          # Beispiel-PGNs und Beispiel-Analysen als JSON im Vertragsformat
├── backend/               # PERSON A
│   ├── CLAUDE.md
│   ├── importer/          # Chess.com-Import, Cache
│   ├── analysis/          # Stockfish-Worker, Klassifikation, Tagging
│   ├── profile/           # Spielerprofil, Daily-Aufgaben
│   └── api/               # FastAPI
├── web/                   # PERSON B
│   ├── CLAUDE.md
│   └── src/
├── engine/                # eigenständiger Strang, Rust, nur UCI
│   └── CLAUDE.md
└── .github/workflows/     # CI pro Ordner
```

| | Person A: Daten & Analyse | Person B: Spielen & Trainieren |
|---|---|---|
| Bereich | `backend/` | `web/` |
| Aufgaben | Import, DB-Schema, Stockfish-Analyse, Klassifikation, Tags, Profil, Daily-Aufgaben, API | Brett, Wiedergabe, Puzzle-Modus, Bot-Spiel, Analyse-Ansicht, Retry-Modus, Dashboard |
| Schnittstelle | stellt die API bereit | nutzt die API |

`engine/` ist ein dritter, unabhängiger Strang ohne Abhängigkeit zu Backend oder Frontend. Wer gerade weniger Last hat, arbeitet daran (Zuweisung später).

## 7. Regeln gegen Konflikte (in die CLAUDE.md-Dateien übernehmen)

1. **Verzeichnis-Besitz:** Jede Claude-Code-Instanz ändert nur den eigenen Ordner. Änderungen an `contracts/` oder dem Ordner der anderen Person werden nur vorgeschlagen (als Issue, Kommentar oder Entwurf im PR), nicht selbst durchgeführt.
2. **Vertrag zuerst:** Neue Felder oder Endpunkte kommen zuerst in `contracts/` (kleiner PR, beide geben frei). Danach implementiert Person A das Backend, Person B arbeitet bis dahin gegen die **Fixtures**. TypeScript-Typen im Frontend werden aus `openapi.json` generiert (z. B. `openapi-typescript`), damit ein Vertragsbruch beim Build auffällt.
3. **Git-Workflow:**
   - `main` ist geschützt, es gibt nur Feature-Branches nach dem Muster `a/<thema>` und `b/<thema>` (Engine: `e/<thema>`).
   - Kleine PRs, eine Aufgabe pro Branch, die jeweils andere Person reviewt jeden PR.
   - Täglich auf `main` rebasen. Commit-Messages nach Conventional Commits (`feat:`, `fix:`, `docs:` …).
   - Jede Claude-Code-Instanz arbeitet in einem eigenen `git worktree`, nie zwei Sessions im selben Ordner.
4. **Geteilte Dateien sind selten und angekündigt:** Root-`CLAUDE.md`, `CODEOWNERS`, CI-Konfiguration und `contracts/` ändern nur beide gemeinsam per PR. Lockfiles liegen pro Ordner. `CODEOWNERS` und Branch-Protection erzwingen die Reviews.
5. **Vor dem PR:** Tests und Linter im eigenen Ordner müssen grün sein.

## 8. Meilensteine

| Phase | Person A | Person B | Sync |
|---|---|---|---|
| 0 | Repo, CI, Contract-Entwurf | dito (gemeinsam) | Contract v1 festlegen |
| 1 | Chess.com-Import, DB | Brett und PGN-Wiedergabe (mit Fixtures) | |
| 2 | Stockfish-Analyse, Klassifikation | Analyse-Ansicht mit Bewertungskurve | Erste Integration: echte Analyse im Frontend |
| 3 | Puzzle-Daten aus Lichess-DB laden | Puzzle-Modus mit Rating | |
| 4 | Profil, Motiv-Tags | Bot-Spiel (Stockfish-Stärkeregler, Maia) | Contract v2 |
| 5 | Daily-Aufgaben, Erklärungsschicht | Dashboard, Retry-Modus | |
| 6 | Eigene Engine einbinden | Eigene Engine einbinden | |

Der Meilenstein "Import + Stockfish-Analyse + Anzeige" (Phase 2) ist der erste, den beide täglich nutzen können.

## 9. Dein Auftrag

Erzeuge im Repo-Root folgende Dateien. Arbeite in einem Branch `docs/project-setup` und öffne keinen PR, ohne dass die Entwickler zugestimmt haben.

1. **`CLAUDE.md` (Root):** Kurz (ca. 60–100 Zeilen). Inhalt: Projektziel in 3 Sätzen, Struktur, Stack, die fachlichen Leitplanken aus Abschnitt 5, die Konfliktregeln aus Abschnitt 7, Sprachregeln, Verweis auf `README.md` und `docs/`. Keine langen Erklärungen, die sich aus dem Code ergeben.
2. **`backend/CLAUDE.md`:** Besitz- und Arbeitsregeln für Person A (nur in `backend/` ändern), Befehle für Setup, Tests, Lint und Start (`uv`, `pytest`, `ruff`, `uvicorn`), Analyse-Pipeline und Datenquellen aus Abschnitt 4, Hinweis auf den Vertrag in `contracts/`.
3. **`web/CLAUDE.md`:** dasselbe für Person B (nur in `web/` ändern), Befehle (`npm`/`pnpm`, `vitest`, `eslint`, Dev-Server), Frontend-Funktionen und die Puzzle-Besonderheit (erster Lösungszug ist der Gegnerzug), Typen aus `openapi.json` generieren, bis zur Backend-Fertigstellung gegen `contracts/fixtures/` arbeiten.
4. **`engine/CLAUDE.md`:** Regeln für den Rust-Strang: ausschließlich UCI, kein Zugriff auf Backend oder Frontend, Test-Strategie (Perft-Tests für die Zuggenerierung, danach Spiel gegen Stockfish mit begrenzter Stärke zur Elo-Abschätzung).
5. **`CODEOWNERS`:** `backend/` → Person A, `web/` → Person B, `engine/` → beide, `contracts/` und Root-Dateien → beide. Verwende Platzhalter wie `@PERSON_A_HANDLE` und `@PERSON_B_HANDLE`.
6. **`README.md`:** Für Menschen. Projektbeschreibung, Setup pro Ordner, Git-Workflow, Review-Regeln, wie man einen `git worktree` anlegt und wie Branch-Protection auf GitHub einzurichten ist (die Einstellung nehmen die Entwickler selbst vor, beschreibe die Schritte).
7. **`.gitignore`:** Für Python, Node, Rust, `.env`, Datenbanken, Datendateien, Engine-Binaries und Netzgewichte.
8. **`contracts/`:** Ein erster Entwurf von `openapi.json` mit den Endpunkten für Partien (Import anstoßen, Liste, Details), Analyse (Status, Ergebnis pro Partie mit Zügen, Bewertungen, Klassifikation, Wendepunkten) und Puzzles (nächste Aufgabe, Lösung prüfen, Rating-Update). Dazu 2–3 realistische Fixtures (eine kurze Beispielpartie im PGN-Format und die zugehörige Analyse als JSON im Vertragsformat).
9. **`.github/workflows/`:** Je ein einfacher CI-Job für `backend`, `web` und `engine`, der nur bei Änderungen im jeweiligen Ordner läuft (Lint + Tests). Lege nur das Gerüst an. Solange es keinen Code gibt, dürfen die Jobs leer durchlaufen.
10. **`scripts/`:** Platzhalter-Skripte (mit Kommentaren) zum Herunterladen der Lichess-Puzzle-DB, von Stockfish und der Maia-Gewichte. Prüfe vor dem Schreiben die aktuellen offiziellen Download-Quellen, statt URLs aus dem Gedächtnis zu übernehmen.

### Arbeitsweise dabei
- Lies zuerst dieses Briefing und prüfe, ob das Repo leer ist oder schon Dateien enthält. Überschreibe nichts Vorhandenes ohne Rückfrage.
- Erstelle zuerst einen kurzen Plan und zeige ihn den Entwicklern, bevor du viele Dateien erzeugst.
- Halte die `CLAUDE.md`-Dateien schlank. Sie werden bei jeder Session geladen. Alles, was nur gelegentlich gebraucht wird, gehört nach `docs/` und wird aus der `CLAUDE.md` verlinkt.
- Frage bei Unklarheiten nach, statt zu raten. Besonders bei den offenen Entscheidungen in Abschnitt 11.
- Behaupte nichts über Versionsstände, URLs oder API-Details, die du nicht geprüft hast. Recherchiere sie oder kennzeichne sie als zu prüfen.

## 10. Was du nicht tun sollst

- Keinen Anwendungscode schreiben. Dieser Auftrag ist nur das Projektgerüst.
- Keine SSH-Keys, Tokens oder Zugangsdaten anlegen oder verlangen.
- Keine Branch-Protection oder GitHub-Einstellungen selbst ändern. Beschreibe sie nur.
- Keine großen Dateien (Datenbanken, Engine-Binaries) ins Repo legen.

## 11. Offene Entscheidungen (bitte die Entwickler fragen, bevor du sie festschreibst)

1. Frontend-Framework: React oder Svelte?
2. Backend-Sprache: Python (Annahme) oder etwas anderes?
3. Sprache der eigenen Engine: Rust (Annahme), C++ oder Java?
4. Chess.com-Usernamen und ungefähre Spielstärke beider Entwickler (bestimmt später Maia-Stufen und Puzzle-Startrating).
5. Welches Sprachmodell die Erklärungsschicht nutzen soll (API mit Kosten oder lokales Modell, z. B. über Ollama).
6. Wer von beiden ist Person A und wer Person B?
