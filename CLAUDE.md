# Chess Coach – gemeinsame Regeln

Persönlicher, lokaler Schach-Coach für zwei Entwickler. Importiert eigene Chess.com-Partien, analysiert sie mit Stockfish, leitet ein Spielerprofil ab und bietet Training (Taktik, Daily-Aufgaben, Partieanalyse, Bot-Spiel). Eine selbstgebaute Rust-Engine ist ein eigenständiges Lernmodul.

Läuft nur lokal, keine Cloud, keine Nutzerverwaltung. Privates Hobbyprojekt ohne Zeitdruck.

## Struktur und Besitz

| Ordner | Besitz | Inhalt |
|---|---|---|
| `backend/` | Person A (Leandro) | Python, FastAPI, Import, Analyse, Profil, API |
| `web/` | Person B (Justin) | React + Vite + TypeScript, Brett, Training, Dashboard |
| `engine/` | beide | eigene Engine in Rust, nur UCI |
| `contracts/` | beide | `openapi.json` + `fixtures/` (Schnittstelle Backend ↔ Web) |
| `scripts/` | beide | Download-Skripte (Puzzle-DB, Stockfish, Maia) |
| `docs/` | beide | Hintergrund, Briefing, Detailregeln |

Jeder Unterordner hat eine eigene `CLAUDE.md` mit Befehlen und Details.

## Stack

- Backend: Python 3.12+, FastAPI, `python-chess`, SQLite, `uv`, `pytest`, `ruff`
- Web: TypeScript, React, Vite, `chessground`, `chess.js`, `vitest`, `eslint`, `prettier`
- Engines über UCI: Stockfish (Analyse + Gegner), Maia/Lc0 (menschlicher Gegner), eigene Rust-Engine (nur Gegner)
- CI: GitHub Actions, ein Job pro Ordner

## Fachliche Leitplanken (verbindlich)

1. **Stockfish liefert die Wahrheit, das Sprachmodell erklärt nur.** Das LLM berechnet nie Züge oder Bewertungen. Es bekommt strukturierte Fakten; jeder genannte Zug wird gegen Regeln und Engine-Linien geprüft.
2. **Kein Cheating-Werkzeug.** Nur abgeschlossene Partien analysieren, nur auf eigenem Brett trainieren. Nichts, was laufende Chess.com-Partien ausliest oder beeinflusst.
3. **Lizenzen:** Stockfish und Maia sind GPL – privat unkritisch, vor einer Veröffentlichung prüfen. Lichess-Daten sind CC0. Sammlungen wie Caissabase bleiben lokal.
4. **Keine großen Dateien im Repo:** Puzzle-CSV, Partiearchive, Datenbanken, Engine-Binaries und Netzgewichte sind in `.gitignore` und kommen per `scripts/`.
5. **Keine Secrets im Repo.** API-Keys liegen in `.env`.

## Regeln gegen Konflikte

1. **Verzeichnis-Besitz:** Ändere nur den Ordner deiner Person. Änderungen an `contracts/` oder fremden Ordnern nur vorschlagen (Issue, PR-Kommentar, Entwurf), nicht selbst durchführen.
2. **Vertrag zuerst:** Neue Felder/Endpunkte zuerst als kleiner PR in `contracts/` (beide stimmen inhaltlich zu, Leandro gibt frei). Dann implementiert A das Backend; B arbeitet bis dahin gegen `contracts/fixtures/`. Web-Typen werden aus `openapi.json` generiert.
3. **Git:**
   - `main` ist geschützt. Branches: `a/<thema>`, `b/<thema>`, `e/<thema>` (Engine), `docs/<thema>`.
   - Kleine PRs, eine Aufgabe pro Branch. Gemergt wird erst, wenn die CI-Checks (`backend`, `web`, `engine`) grün sind. PRs im eigenen Ordner merged die Person selbst; **PRs, die geteilte Dateien ändern (`contracts/`, CI, `scripts/`, Root-Dateien, `docs/decisions.md`), gibt Leandro (Repo-Owner) frei** (`CODEOWNERS`). Die andere Person darf jederzeit kommentieren.
   - Täglich auf `main` rebasen. Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`).
   - Jede Claude-Code-Session in einem eigenen `git worktree`, nie zwei Sessions im selben Ordner.
4. **Geteilte Dateien** (Root-`CLAUDE.md`, `CODEOWNERS`, CI, `contracts/`) nur gemeinsam per PR ändern. Lockfiles liegen pro Ordner.
5. **Vor dem PR:** Tests und Linter im eigenen Ordner grün.
6. Nie einen PR öffnen oder pushen, ohne dass der Entwickler zugestimmt hat.

## Arbeitsweise für Claude

- **Was als Nächstes?** `docs/roadmap.md`: die erste offene Aufgabe der eigenen Person in der aktuellen Phase. Engine-Aufgaben (E) nur, wenn diese Person in `docs/decisions.md` als Engine-Besitzer eingetragen ist.
- Beide Entwickler wollen den Code verstehen: Entscheidungen kurz erklären, Änderungen klein halten.
- Keine Versionsstände, URLs oder API-Details behaupten, die nicht geprüft sind – recherchieren oder als „zu prüfen“ markieren.
- Bei offenen Entscheidungen nachfragen statt raten (siehe `docs/decisions.md`).

## Sprache

- Gespräche und Dokumentation: Deutsch.
- Code, Bezeichner, Kommentare, Commit-Messages: Englisch.

## Weiterlesen

- `README.md` – Setup und Workflow für Menschen
- `docs/roadmap.md` – Phasen und Aufgaben pro Person
- `docs/decisions.md` – getroffene und offene Entscheidungen
- `docs/git-workflow.md` – Worktrees, Rebase, Reviews im Detail
- `docs/PROJEKT-BRIEFING.md` – ursprüngliches Projekt-Briefing (Meilensteine, Fachlichkeit)
