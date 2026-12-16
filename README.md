<div align="center">

# ♞ chess-coach

**Dein persönlicher Schach-Coach – lokal, ehrlich, mit Stockfish als Schiedsrichter.**

Importiert deine Chess.com-Partien, findet deine Fehler und trainiert genau die.

[![backend](https://github.com/LeandroCell/chess-coach/actions/workflows/backend.yml/badge.svg)](https://github.com/LeandroCell/chess-coach/actions/workflows/backend.yml)
[![web](https://github.com/LeandroCell/chess-coach/actions/workflows/web.yml/badge.svg)](https://github.com/LeandroCell/chess-coach/actions/workflows/web.yml)
[![engine](https://github.com/LeandroCell/chess-coach/actions/workflows/engine.yml/badge.svg)](https://github.com/LeandroCell/chess-coach/actions/workflows/engine.yml)

![Python](https://img.shields.io/badge/Python-3.12+-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Stockfish](https://img.shields.io/badge/Engine-Stockfish-5d9948)
![Rust](https://img.shields.io/badge/Rust-eigene_Engine-000000?logo=rust&logoColor=white)

</div>

---

## ✨ Was der Coach kann

| | Funktion | Stand |
|---|---|---|
| 📥 | **Import** – eigene Chess.com-Partien laden; fertige Partien kommen automatisch nach | ✅ läuft |
| 📋 | **Partienliste** – Sieg/Niederlage aus deiner Sicht, Eröffnungsname, Bilanz | ✅ läuft |
| ⏯️ | **Wiedergabe** – Zug für Zug, Tastatur, Uhren und Bedenkzeit pro Zug | ✅ läuft |
| ♟️ | **Freies Brett** – im chess.com-Stil, erkennt die Eröffnung | ✅ läuft |
| 📊 | **Bewertungsbalken** – Stockfish-Bewertung neben jedem Brett | ✅ läuft |
| 🎉 | **Sieg-Animation** – Konfetti, wenn du gewinnst | ✅ läuft |
| 🎨 | **Einstellungen** – 15 Brett-Designs, Figurenstil, Notation (Nf3/Sf3/♘f3), Hell/Dunkel, Akzentfarbe | ✅ läuft |
| 🔍 | **Partieanalyse** – Zugbewertung wie Chess.com (Brillant bis Patzer), Genauigkeit, Bewertungskurve, bester Zug als Pfeil | ✅ läuft |
| 🧩 | **Taktik-Puzzles** – Lichess-Datenbank mit Rating (Glicko-2), Hinweise, Statistik und Puzzle-Errungenschaften | ✅ läuft |
| 🤖 | **Coach-Spiel** – Stockfish oder menschlich spielende Maia-Bots, Stärke wählbar, Sprüche während der Partie, Nachbesprechung danach | ✅ läuft |
| 🧠 | **Spielerprofil & Daily-Aufgaben** – Reiter „Heute“ mit Tagesplan, eigene Patzer als Training | ✅ läuft |
| 🏆 | **Errungenschaften** – Rang, Rekorde, Medaillen, Rating pro Modus, Schwächen-Analyse | ✅ läuft |
| 📖 | **Eröffnungen** – Statistik pro Eröffnung, Theorie mit erklärten Zügen, Eröffnungstrainer | ✅ läuft |
| 🗣️ | **Erklärungen & Stimme** – warum ein Zug schlecht war, aus Stockfish-Linien oder per Sprachmodell (Claude oder lokal Ollama), vorgelesen mit lokaler Stimme | ✅ läuft |
| 🔁 | **Retry-Modus** – an deinen Fehlerstellen den besseren Zug selbst finden, Stockfish prüft | ✅ läuft |
| ⚙️ | **Eigene Engine** in Rust als Gegner | 🗺️ geplant |

Den genauen Fahrplan zeigt [`docs/roadmap.md`](docs/roadmap.md).

## 🧭 Leitplanken

- **Stockfish liefert die Wahrheit, das Sprachmodell erklärt nur.** Bewertungen kommen immer von der Engine.
- **Kein Cheating-Werkzeug.** Nur abgeschlossene Partien, Training nur auf dem eigenen Brett.
- **Alles lokal.** Keine Cloud, keine Konten – deine Partien bleiben auf deinem Rechner.

## 🏗️ So hängt alles zusammen

```mermaid
flowchart LR
    CC[(Chess.com<br/>Archiv)] -->|fertige Partien| BE
    subgraph local[Dein Rechner]
        WEB[web/<br/>React + chessground] <-->|REST /api| BE[backend/<br/>FastAPI]
        BE <-->|UCI| SF[Stockfish]
        BE --- DB[(SQLite)]
        BE -.->|später| ENG[engine/<br/>eigene Rust-Engine]
    end
    CT{{contracts/<br/>openapi.json}} -.->|Typen| WEB
    CT -.->|Abgleich im Test| BE
```

Die Schnittstelle steht in [`contracts/openapi.json`](contracts/openapi.json). Das Web erzeugt seine Typen daraus, das Backend prüft sich in Tests dagegen – passt etwas nicht, wird die CI rot.

## 🚀 Schnellstart

Voraussetzungen: Git, [uv](https://docs.astral.sh/uv/) (Python), Node.js + [pnpm](https://pnpm.io/). Skripte in Git Bash ausführen.

**1. Stockfish und Eröffnungsliste holen** (bleiben lokal, nicht im Git)

```bash
scripts/download-stockfish.sh
scripts/download-openings.sh         # Lichess-Eröffnungsliste: Namen, Buchzüge, Theorie (~400 KB)
```

Ohne die Eröffnungsliste gibt es nur die groben Chess.com-Namen und keine Buchzüge; wird sie später geholt, bekommen auch alte Analysen ihre Buchzüge. Das Stockfish-Skript entpackt auch unter Windows ohne `unzip` (über `tar.exe` von Windows oder PowerShell) und gibt am Ende die Zeile `STOCKFISH_PATH=...` für `backend/.env` aus.

**2. Backend starten**

```bash
cd backend
cp .env.example .env          # STOCKFISH_PATH: die Zeile, die das Skript ausgibt
uv sync
uv run alembic upgrade head   # Datenbank anlegen/aktualisieren
uv run uvicorn api.main:app --reload
```

→ läuft auf http://localhost:8000 (`/api/health` zum Testen)

**Optional unter Windows: Backend automatisch starten.** Startet das Backend bei jeder Anmeldung ohne Fenster und startet es neu, wenn es abstürzt (Aufgabenplanung, keine Adminrechte). Nützlich für die Vercel-Seite, die das Backend auf dem eigenen Rechner braucht. Vor jedem Start laufen neue Migrationen. Log: `%LOCALAPPDATA%\chess-coach\backend.log`.

```powershell
powershell -ExecutionPolicy Bypass -File scripts\install-backend-autostart.ps1     # einrichten
powershell -ExecutionPolicy Bypass -File scripts\uninstall-backend-autostart.ps1   # entfernen
```

Nach Änderungen am Backend-Code: `uninstall` und wieder `install`, oder den Prozess auf Port 8000 beenden – er startet nach 10 s neu.

**3. Web starten**

```bash
cd web
pnpm install
cp .env.example .env.local    # VITE_API_MODE=api und deinen Chess.com-Namen eintragen
pnpm dev
```

→ http://localhost:5173. Ohne Backend geht es auch: `VITE_API_MODE=fixtures` zeigt Beispieldaten.

<details>
<summary>Weitere Daten (Maia, Puzzles)</summary>

```bash
scripts/download-maia.sh             # alle Maia-Netze, unter Windows auch Lc0; danach LC0_PATH in backend/.env
scripts/download-puzzles.sh          # Lichess-Puzzle-Datenbank
cd backend && uv run python -m puzzles.lichess   # Puzzles einlesen (--limit N zum Testen)
```

</details>

## 👥 Team

| | Rolle | Ordner | Branch |
|---|---|---|---|
| **Leandro** ([@LeandroCell](https://github.com/LeandroCell)) | Daten & Analyse | `backend/` | `a/…` |
| **Justin** ([@Vae03](https://github.com/Vae03)) | Spielen & Trainieren | `web/` | `b/…` |
| **Leandro** (Justin reviewt) | Engine | `engine/` | `e/…` |

```
backend/     Python, FastAPI, Stockfish-Analyse, Puzzles     (Leandro)
web/         React + TypeScript + Vite, Brett, Training      (Justin)
engine/      eigene Engine in Rust, nur UCI                  (Leandro)
contracts/   openapi.json + Fixtures = Schnittstelle         (beide)
scripts/     Downloads: Puzzle-DB, Stockfish, Maia           (beide)
docs/        Roadmap, Entscheidungen, Workflow, Briefing     (beide)
```

Entscheidungen stehen in [`docs/decisions.md`](docs/decisions.md), die Analyse-Formeln in [`docs/analysis-notes.md`](docs/analysis-notes.md).

## 🤝 Arbeitsweise

- `main` ist geschützt: alles über Branches und Pull Requests, gemergt wird nur mit grüner CI (`backend`, `web`, `engine`).
- Eine Aufgabe pro Branch, kleine PRs, [Conventional Commits](https://www.conventionalcommits.org/) auf Englisch.
- PRs im eigenen Ordner merged die Person selbst. **Geteilte Dateien** (`contracts/`, `.github/`, `scripts/`, Root-Dateien, `docs/decisions.md`) gibt Leandro frei – `CODEOWNERS` fordert das automatisch an.
- Vertrag zuerst: neue Felder oder Endpunkte erst in `contracts/`, dann Backend; das Web arbeitet so lange gegen die Fixtures.

### Mit Claude Code

1. **Eigener Worktree pro Aufgabe**, nie zwei Sessions im selben Ordner:
   ```bash
   git fetch origin
   git worktree add ../chess-coach-b-board -b b/board origin/main
   ```
2. **Claude im eigenen Unterordner starten**, damit Root- und Ordner-Regeln geladen sind:
   ```bash
   cd ../chess-coach-b-board/web
   claude
   ```
3. Zu Claude z. B.: „Nimm die nächste Aufgabe aus der Roadmap.“
4. Nach dem Merge aufräumen: `git worktree remove ../chess-coach-b-board`

Details: [`docs/git-workflow.md`](docs/git-workflow.md).

<details>
<summary>🔒 Branch-Protection einrichten (einmalig, durch den Repo-Owner)</summary>

Damit niemand direkt auf `main` pushen kann, jede Änderung über einen PR mit grüner CI läuft und geteilte Dateien Leandros Freigabe brauchen:

1. **Justin als Collaborator** hinzufügen (falls noch nicht geschehen): *Settings → Collaborators → Add people*, Rolle **Write**.
2. *Settings → Rules → Rulesets → New ruleset → New branch ruleset*
   - **Name:** `protect-main`, **Enforcement status:** Active
   - **Bypass list:** *Add bypass → Repository admin*, Modus **„For pull requests only“**. Damit kann Leandro eigene PRs mit geteilten Dateien mergen (GitHub erlaubt kein Approval des eigenen PRs), aber auch er kann nicht direkt auf `main` pushen. Den Bypass nur nutzen, wenn die Checks grün sind.
   - **Target branches:** *Add target → Include default branch*
   - Haken setzen bei:
     - **Restrict deletions**
     - **Block force pushes**
     - **Require a pull request before merging**
       - *Required approvals:* **0** (Freigaben fordert nur `CODEOWNERS`, also nur bei geteilten Dateien)
       - **Require review from Code Owners**
       - **Dismiss stale pull request approvals when new commits are pushed**
       - **Require conversation resolution before merging** (optional)
   - Bei *Require a pull request before merging* bleibt „Require approval of the most recent reviewable push“ aus. Sonst blockiert es Leandros PRs unnötig.
     - **Require status checks to pass** → *Add checks*: `backend`, `web`, `engine` (sie erscheinen in der Liste, sobald sie einmal gelaufen sind). Die Workflows laufen bei jedem PR; ist der eigene Ordner nicht betroffen, wird der Job per `if:` übersprungen und zählt als grün. Ein per Pfadfilter übersprungener Workflow bliebe dagegen „Pending“ und würde den PR blockieren.
   - **Create** klicken.
3. Optional unter *Settings → General → Pull Requests*: „Automatically delete head branches“ aktivieren.

Ergebnis:
- **Jeder PR** lässt sich erst mergen, wenn `backend`, `web` und `engine` grün sind.
- **PRs nur im eigenen Bereich** (z. B. Justin in `web/`, Leandro in `backend/`) merged die Person selbst.
- **PRs mit geteilten Dateien** brauchen Leandros Approval (Code Owner); Leandros eigene merged er über den Bypass.
- **Direkte Pushes** auf `main` sind für beide gesperrt.

</details>

## 📜 Lizenzen und Daten

Stockfish, Lc0, Maia und das Brett-Paket `@lichess-org/chessground` stehen unter **GPL-3.0**. Engines und Netze werden nur lokal heruntergeladen, nicht ins Repo gelegt. Lichess-Daten sind **CC0**. Große Daten, Datenbanken, Engine-Binaries und Netze stehen in `.gitignore`. Bevor das Repo öffentlich weiterverbreitet oder die App veröffentlicht wird: Lizenzen prüfen.

<div align="center">
<sub>Privates Hobbyprojekt von Leandro & Justin · gebaut mit viel ♟️ und Claude Code</sub>
</div>
