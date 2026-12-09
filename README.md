# chess-coach

Ein persönlicher, lokaler Schach-Coach. Er importiert eigene Partien von Chess.com, analysiert sie mit Stockfish und erkennt Fehler. Daraus leitet er ein Spielerprofil ab und bietet Training: Taktikaufgaben, Daily-Aufgaben, Partieanalyse und Spiel gegen Bots. Dazu kommt eine selbstgebaute Schach-Engine in Rust als Lernprojekt.

Läuft nur lokal. Privates Hobbyprojekt, kein Cheating-Werkzeug: Es analysiert nur abgeschlossene Partien.

## Team

| | Rolle | Ordner | Branch-Präfix |
|---|---|---|---|
| Leandro (@LeandroCell) | Person A – Daten & Analyse | `backend/` | `a/` |
| Justin (@PERSON_B_HANDLE) | Person B – Spielen & Trainieren | `web/` | `b/` |
| offen | Engine | `engine/` | `e/` |

Was als Nächstes dran ist, steht in [`docs/roadmap.md`](docs/roadmap.md). Entscheidungen stehen in [`docs/decisions.md`](docs/decisions.md).

## Struktur

```
backend/     Python, FastAPI, Stockfish-Analyse            (Leandro)
web/         React + TypeScript + Vite                       (Justin)
engine/      eigene Engine in Rust, nur UCI                  (offen)
contracts/   openapi.json + Fixtures = Schnittstelle         (beide)
scripts/     Downloads: Puzzle-DB, Stockfish, Maia           (beide)
docs/        Roadmap, Entscheidungen, Workflow, Briefing     (beide)
```

## Setup

Voraussetzungen: Git, und je nach Ordner [uv](https://docs.astral.sh/uv/) (Python), Node.js + pnpm oder Rust (rustup).

**Backend** (noch ohne Code)
```bash
cd backend
uv sync
uv run pytest
uv run uvicorn api.main:app --reload   # Pfad wird festgelegt, sobald es die App gibt
```

**Web** (noch ohne Code)
```bash
cd web
pnpm install
pnpm gen:api     # Typen aus contracts/openapi.json
pnpm dev
```

**Engine** (noch ohne Code)
```bash
cd engine
cargo test
```

**Externe Engines und Daten** (bleiben lokal, nicht im Git; Skripte in Git Bash ausführen)
```bash
scripts/download-stockfish.sh
scripts/download-maia.sh 1500 1700     # Lc0 separat installieren, siehe Kommentar im Skript
scripts/download-puzzles.sh            # erst ab Phase 3 nötig
```
Pfade kommen in `backend/.env` (nie committen).

## Mit Claude Code arbeiten

1. **Eigener Worktree pro Aufgabe**, nie zwei Sessions im selben Ordner:
   ```bash
   git fetch origin
   git worktree add ../chess-coach-b-board -b b/board origin/main
   ```
2. **Claude im eigenen Unterordner starten**, damit Root- und Ordner-Regeln sofort geladen sind:
   ```bash
   cd ../chess-coach-b-board/web
   claude
   ```
3. Zu Claude z. B.: „Nimm die nächste Aufgabe aus der Roadmap.“
4. Nach dem Merge aufräumen: `git worktree remove ../chess-coach-b-board`

Details: [`docs/git-workflow.md`](docs/git-workflow.md).

## Git-Workflow und Reviews

- `main` ist geschützt. Alles läuft über Feature-Branches und Pull Requests.
- Eine Aufgabe pro Branch, kleine PRs, Conventional Commits (`feat:`, `fix:`, `docs:` …) auf Englisch.
- **Die andere Person reviewt jeden PR.** `CODEOWNERS` fordert das Review automatisch an.
- `contracts/`, `.github/`, `CODEOWNERS` und Root-Dateien brauchen beide.
- Vor dem PR: Tests und Linter im eigenen Ordner grün. CI prüft das pro Ordner.
- Täglich `git fetch origin && git rebase origin/main`.

## Branch-Protection einrichten (einmalig, durch den Repo-Owner)

Damit niemand direkt auf `main` pushen kann und jede Änderung über einen PR mit Freigabe läuft:

1. **Justin als Collaborator** hinzufügen (falls noch nicht geschehen): *Settings → Collaborators → Add people*, Rolle **Write**.
2. `CODEOWNERS`: `@PERSON_B_HANDLE` durch Justins GitHub-Handle ersetzen (per PR).
3. *Settings → Rules → Rulesets → New ruleset → New branch ruleset*
   - **Name:** `protect-main`, **Enforcement status:** Active
   - **Bypass list:** leer lassen (dann gilt die Regel auch für den Owner)
   - **Target branches:** *Add target → Include default branch*
   - Haken setzen bei:
     - **Restrict deletions**
     - **Block force pushes**
     - **Require a pull request before merging**
       - *Required approvals:* **1**
       - **Require review from Code Owners**
       - **Dismiss stale pull request approvals when new commits are pushed**
       - **Require conversation resolution before merging** (optional)
   - *Require status checks to pass* vorerst **nicht** aktivieren: Die CI-Jobs laufen nur bei Änderungen im jeweiligen Ordner. Ein Pflicht-Check würde PRs ohne passende Änderungen blockieren. Das kann später nachgezogen werden.
   - **Create** klicken.
4. Optional unter *Settings → General → Pull Requests*: „Automatically delete head branches“ aktivieren.

Wichtig: Auf GitHub kann niemand den eigenen PR freigeben. Mit „1 Approval“ muss also immer **die andere Person** zustimmen.

## Lizenzen und Daten

Stockfish, Lc0 und Maia stehen unter GPL-3.0. Sie werden nur lokal heruntergeladen, nicht ins Repo gelegt. Lichess-Daten sind CC0. Große Daten, Datenbanken, Engine-Binaries und Netze stehen in `.gitignore`. Bevor das Repo öffentlich weiterverbreitet oder die App veröffentlicht wird, die Lizenzen prüfen.
