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

## Offen

| Thema | Wann nötig |
|---|---|
| Engine-Besitzer (wer `engine/` umsetzt; die andere Person reviewt) | frühestens nach Phase 2 |
| Sprachmodell der Erklärungsschicht (API wie Claude oder lokal z. B. über Ollama) | Phase 5 |
| Ungefähre Spielstärke beider (für Maia-Stufen und Puzzle-Startrating; lässt sich nach dem Import aus den Chess.com-Ratings ablesen) | Phase 3 |
| Werkzeug für Engine-Matches (`cutechess-cli` oder `fastchess`) | Engine-Strang |
