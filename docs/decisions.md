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
| Puzzle-Rating | Glicko-2, ein Rating pro lokaler Installation. Startwert aus dem Chess.com-Rating des zuletzt importierten Accounts (letzte Partie in Rapid, sonst Blitz, Bullet, Daily; ohne Import 1500). Startabweichung 250, Volatilität 0.06, τ = 0.5, Abweichung nie unter 50. Jede Aufgabe zählt nur beim ersten Lösen oder Scheitern | 2026-12-10 |
| Web-Vorschau auf Vercel | Ausnahme von „nur lokal“: Nur `web/` läuft auf Vercel, nur im Fixture-Modus (`VITE_API_MODE=fixtures`, Beispieldaten aus `contracts/fixtures/`). Kein Backend, keine echten Partien, keine `.env`-Werte in der Cloud. Nicht öffentlich: Vercel Deployment Protection (Vercel Authentication, Umfang „All Deployments“), weil chessground und Stockfish GPL sind und eine öffentliche URL eine Veröffentlichung wäre. Projekt im Vercel-Account von Leandro (Issue #41) | 2026-12-10 |
| Eigene Puzzles und Wiederholung | Aus eigenen Fehlern und Patzern analysierter Partien, nur wenn der beste Zug eindeutig ist (mindestens 10 Prozentpunkte Gewinnchance vor der zweitbesten Linie, Stellung nicht schon verloren). Lösung = ein Zug. Wiederholung nach Leitner: gelöst → nächster Kasten (1, 3, 7, 14, 30, 60 Tage), verfehlt → zurück auf 1 Tag. Eigene Puzzles ändern das Puzzle-Rating nicht | 2026-12-10 |
| Sprachmodell der Erklärungsschicht | Umschaltbar per `CHESS_COACH_EXPLAIN_PROVIDER` in `backend/.env`: Claude-API (Standardmodell `claude-opus-5-5`, Zugang über `ant auth login` oder `ANTHROPIC_API_KEY`) oder lokal über Ollama. Leer = aus. Bei Claude gehen nur die Zugfakten einer Stellung an Anthropic (Abweichung von „nur lokal“, bewusst gewählt). Erklärungen werden gespeichert und nur einmal bezahlt | 2026-12-10 |

## Offen

| Thema | Wann nötig |
|---|---|
| Engine-Besitzer (wer `engine/` umsetzt; die andere Person reviewt) | frühestens nach Phase 2 |
| Ungefähre Spielstärke beider für die Maia-Stufen (lässt sich nach dem Import aus den Chess.com-Ratings ablesen; das Puzzle-Startrating ist entschieden) | Phase 4 |
| Werkzeug für Engine-Matches (`cutechess-cli` oder `fastchess`) | Engine-Strang |
