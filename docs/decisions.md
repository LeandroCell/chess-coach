# Entscheidungen

## Getroffen

| Thema | Entscheidung | Datum |
|---|---|---|
| Rollen | Person A = Leandro (@LeandroCell, `backend/`), Person B = Justin (@Vae03, `web/`) | 2026-12-09 |
| Reviews | Pflicht-Checks `backend`, `web`, `engine` müssen grün sein. PRs im eigenen Ordner merged die Person selbst; PRs mit geteilten Dateien (`CODEOWNERS`) gibt Leandro als Repo-Owner frei | 2026-12-09 |
| Backend | Python 3.12+, FastAPI, `uv` | 2026-12-09 |
| Frontend | React + TypeScript + Vite | 2026-12-09 |
| Eigene Engine | Rust, nur UCI | 2026-12-09 |
| Chess.com-Accounts | Leandro: `aicev2`, Justin: `JstnChessIl` (Standard-Usernamen für den Import) | 2026-12-09 |
| ORM | SQLAlchemy 2.0 (typisierte Modelle mit `Mapped[]`). DB-Modelle bleiben getrennt von den Pydantic-Schemas der API, damit die API-Form allein dem Vertrag folgt. Gegen SQLModel, weil es DB- und API-Form koppelt. | 2026-12-09 |
| Migrationen | Alembic von Anfang an, damit importierte Partien und spätere Analysen Schemaänderungen überleben | 2026-12-09 |
| Puzzle-Rating | Glicko-2, ein Rating pro lokaler Installation. Rating auf der Lichess-Puzzle-Skala. Startwert aus dem Chess.com-Rating des zuletzt importierten Accounts (letzte Partie in Rapid, sonst Blitz, Bullet, Daily), umgerechnet über die ChessGoals-Blitz-Tabelle (`backend/analysis/rating_scale.py`, Issue #62, 2026-12-11); ohne Import 1500. Puzzle und Rating liefern dazu `chesscomEstimate` (dieselbe Tabelle) für die Anzeige. Startabweichung 250, Volatilität 0.06, τ = 0.5, Abweichung nie unter 50. Jede Aufgabe zählt nur beim ersten Lösen oder Scheitern. Ein Hinweis vor diesem ersten Abschluss oder Aufgeben zählt als verloren (Issue #80, 2026-12-11) | 2026-12-10 |
| Web-App auf Vercel, Backend lokal | Ausnahme von „nur lokal“ nur für die Oberfläche: `web/` läuft auf Vercel im api-Modus (`VITE_API_MODE=api`, `VITE_API_BASE_URL=http://127.0.0.1:8000`). Der Browser ruft damit das Backend auf dem **eigenen Rechner** auf; Datenbank, Stockfish und `.env` bleiben lokal, nichts davon liegt in der Cloud, und das Backend ist aus dem Internet nicht erreichbar. Läuft es nicht, zeigt die Seite Fehler statt Daten. Das Backend erlaubt per CORS nur die Produktions-Domain und die Preview-URLs des Projekts (`CHESS_COACH_CORS_ORIGINS`/`_REGEX`); Chrome fragt einmal nach der Freigabe für Zugriffe aufs lokale Netzwerk. Backend startet bei der Windows-Anmeldung automatisch (Aufgabenplanung). Nicht öffentlich: Vercel Deployment Protection („All Deployments“), weil chessground und Stockfish GPL sind. Projekt im Vercel-Account von Leandro (Issue #41) | 2026-12-10 |
| Eigene Puzzles und Wiederholung | Aus eigenen Fehlern und Patzern analysierter Partien, nur wenn der beste Zug eindeutig ist (mindestens 10 Prozentpunkte Gewinnchance vor der zweitbesten Linie, Stellung nicht schon verloren). Lösung = ein Zug. Wiederholung nach Leitner: gelöst → nächster Kasten (1, 3, 7, 14, 30, 60 Tage), verfehlt → zurück auf 1 Tag. Eigene Puzzles ändern das Puzzle-Rating nicht | 2026-12-10 |
| Sprachmodell der Erklärungsschicht | `CHESS_COACH_EXPLAIN_PROVIDER=claude` in `backend/.env` schaltet die Claude-API ein (Standardmodell `claude-haiku-5-5` seit 2026-12-14, vorher `claude-opus-5-5`; anderes per `CHESS_COACH_CLAUDE_MODEL`, Zugang über `ant auth login` oder `ANTHROPIC_API_KEY`). Leer = aus. Lokales Ollama wurde am 2026-12-24 entfernt, weil es die Grafikkarte belegte (#132). Bei Claude gehen nur die Zugfakten einer Stellung an Anthropic (Abweichung von „nur lokal“, bewusst gewählt). Erklärungen werden gespeichert und nur einmal bezahlt | 2026-12-10 |
| Engine-Besitzer | Leandro setzt `engine/` um (Branches `e/…`), Justin reviewt | 2026-12-10 |
| Werkzeug für Engine-Matches | Eigenes Skript `scripts/engine-match.py` (python-chess) im Workflow `engine-match`, nur von Hand gestartet, statt `cutechess-cli` oder `fastchess`: nichts zusätzlich zu bauen oder zu installieren, läuft in der CI (auf Leandros Laptop lässt sich die Engine nicht bauen), Ergebnis als Tabelle in der Job-Zusammenfassung. Gegner Stockfish mit `UCI_LimitStrength`/`UCI_Elo`, Elo-Schätzung auf dessen Skala. Messwerte in `engine/CLAUDE.md` (PR #120–#122) | 2026-12-12 |
| Web-Version für Freunde | Chess Coach läuft künftig ganz im Web mit Konten für etwa 20 Eingeladene, ohne laufende Kosten: FastAPI auf Vercel, Postgres, Stockfish im Browser des Nutzers. Löst „nur lokal“ und „Backend lokal“ ab, sobald die Umstellung erfolgt ist; bis dahin gilt die Zeile oben. Maia, KI-Erklärungen und Ranglisten sind nicht in V1. Phase 7 pausiert so lange. Ziel und Grenzen in `SPEC.md`, Architektur mit verworfenen Alternativen in `tasks/plan.md` | 2026-12-24 |

## Offen

| Thema | Wann nötig |
|---|---|
| Ungefähre Spielstärke beider für die Maia-Stufen (lässt sich nach dem Import aus den Chess.com-Ratings ablesen; das Puzzle-Startrating ist entschieden) | Phase 4 |
