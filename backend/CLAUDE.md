# backend/ – Person A (Leandro): Daten & Analyse

Ergänzt die Root-`CLAUDE.md`. Diese Session ändert **nur Dateien in `backend/`**. Änderungen an `contracts/`, `web/`, `engine/` oder Root-Dateien nur vorschlagen.

Branches: `a/<thema>`.

**Nächste Aufgabe:** erste offene `A:`-Aufgabe der aktuellen Phase in `docs/roadmap.md`.

## Befehle

> Alles aus `backend/` heraus ausführen. Python 3.12 (`.python-version`), Abhängigkeiten in `pyproject.toml`, Lockfile `uv.lock`.

```bash
uv sync                                   # Abhängigkeiten installieren
uv run pytest                             # Tests
uv run ruff check . && uv run ruff format --check .   # Lint + Format prüfen
uv run ruff format .                      # formatieren
uv run uvicorn api.main:app --reload      # API lokal starten → http://localhost:8000/api/health
uv run python -m api.export_openapi openapi.json   # generiertes OpenAPI-Schema schreiben (Abgleich: tests/test_contract.py)
uv run alembic upgrade head               # DB anlegen/aktualisieren (Standard: data/chess-coach.db)
uv run python -m puzzles.lichess            # Lichess-Puzzles importieren (CSV aus scripts/download-puzzles.sh, --limit N zum Testen)
uv run alembic revision --autogenerate --rev-id 0003 -m "..."   # neue Migration (fortlaufende Nummer), danach prüfen
```

## Aufbau

- `importer/` – Chess.com-Import: `chesscom.py` (Client, Monate nacheinander, Retry bei 429), `cache.py` (JSON pro Monat in `data/cache/chesscom/`, ETag-Revalidierung; abgeschlossene Monate werden nicht erneut geladen), `pgn.py` (PGN → Züge mit Uhr und Zugzeit, python-chess), `store.py` (Chess.com-Partie → `Game` + `GameMove`, Duplikate werden übersprungen, Varianten und kaputte PGNs ignoriert), `jobs.py` (Importlauf: Nutzer im Request prüfen, Monate im Hintergrund laden; immer nur ein Import und ein Chess.com-Request gleichzeitig)
- `analysis/` – `engine.py` (Stockfish über UCI als Context Manager, `Score` aus Sicht von Weiß, Einstellungen aus der Umgebung, `SharedEngine` für schnelle Einzelbewertungen), `cache.py` (Bewertungen pro EPD + Engine + Einstellungen in `position_evaluations`), `scoring.py` (Gewinnchance, Klassifikation, Genauigkeit, Wendepunkte; Formeln in `docs/analysis-notes.md`), `report.py` (Bewertungen → `GameAnalysis` in Vertragsform), `jobs.py` (Analyse-Job: idempotent anstoßen, immer nur eine Analyse gleichzeitig, Fortschritt pro Halbzug), `auto.py` (nach jedem Import die neuesten unanalysierten Partien des Spielers nacheinander analysieren, Anzahl über `CHESS_COACH_AUTO_ANALYZE`, ohne Engine nichts; in Tests per `conftest.py` aus), `bot.py` (Bot-Zug mit Stärke 100–3200: ab 1320 Elo Stockfish mit `UCI_LimitStrength`/`UCI_Elo`, bei 3200 (`MAX_ELO`) ohne Begrenzung, darunter gewichtete Zufallswahl aus 8 Engine-Linien plus `blunder_chance` (beliebiger legaler Zug, 50 % bei 100 Elo, 0 ab der Untergrenze der Engine), nicht kalibriert; eigener Engine-Prozess `app.state.bot_engine`), `maia.py` (Maia-Bots über Lc0 mit `go nodes 1`; liest die Zugwahrscheinlichkeiten aus `VerboseMoveStats`; Bot-Elo auf Chess.com-Skala, umgerechnet über die ChessGoals-Tabelle auf das Lichess-Rating der Netze, nächstes Netz gewinnt; der Zug wird nach den Wahrscheinlichkeiten des Netzes ausgelost (Temperatur 1, nie stur der wahrscheinlichste); unterhalb von maia-1100 (≈ Chess.com 515) flacher (bis Temperatur 2) und mit `blunder_chance`, nicht kalibriert; ohne `LC0_PATH`/Netze oder über ≈ 1725 Elo spielt Stockfish; mit `engine` im Request fest wählbar, `GET /api/bot/engines` zeigt, was verfügbar ist; eigener Prozess `app.state.maia`), `own_engine.py` (unsere Rust-Engine aus `engine/` als Gegner, nur mit `engine: "own"`; Pfad `OWN_ENGINE_PATH`, ohne ihn 503 bzw. in `/api/bot/engines` nicht verfügbar; keine Stärke-Optionen, darum Suchtiefe nach gemessener Stärke (`STRENGTH`: Tiefe 1 ≈ 1230, 2 ≈ 1510, 4 ≈ 1740, ohne Grenze ≈ 1770 auf Stockfishs UCI_Elo-Skala, Workflow `engine-match`), nächster Wert gewinnt; unter 1230 zusätzlich `blunder_chance`; `maxElo` 1770; eigener Prozess `app.state.own_engine`, in Tests `fake_uci.py`), `phases.py` (Spielphase nach dem Lichess-`Divider`), `clock.py` (Zeitnot), `motifs.py` (Taktikmotive mit Lichess-Themennamen, eigene Erkenner), `tags.py` (ergänzt einen Bericht um die abgeleiteten Felder: v2-Tags und Zugqualität; gespeichert mit `tagsVersion` = Regelversion + Größe der Eröffnungsliste, nicht im Vertrag; weicht sie ab, z. B. weil die Liste später heruntergeladen wurde, wird beim Lesen ohne Engine neu getaggt und gespeichert), `quality.py` (Zugqualität wie Chess.com, Issue #60, Regeln in `docs/analysis-notes.md`). Tests nutzen statt Stockfish `tests/fake_uci.py` und statt Lc0 `tests/fake_lc0.py`.
- `puzzles/` – `lichess.py`: Lichess-Puzzle-CSV einlesen (stapelweise, schon vorhandene IDs werden übersprungen) in `puzzles` + Themen-Index `puzzle_themes`, `glicko2.py` (Glicko-2 nach Glickman), `service.py` (nächstes Puzzle nahe dem Rating, Züge prüfen, Rating nur beim ersten abgeschlossenen Versuch, Hinweis davor oder Aufgeben = verloren; jedes gelöste oder aufgegebene Puzzle kommt mit Hinweisen, Fehlversuchen und Zeit vom Client in `puzzle_history`, `GET /api/puzzles/history`; Startwert aus dem Chess.com-Rating, auf die Lichess-Skala umgerechnet (`analysis/rating_scale.py`), siehe `docs/decisions.md`; `chesscomEstimate` für Puzzle und Rating), `own.py` (eigene Fehler/Patzer aus fertigen Analysen als Puzzles `own-game`: nur eindeutiger bester Zug, Lösung ein Zug, Gegnerzug davor; wird vor `/api/puzzles/next?source=own-game` und `/api/daily` nachgeholt), `review.py` (Spaced Repetition mit Leitner-Kästen 1/3/7/14/30/60 Tage; eigene Puzzles ändern das Rating nie)
- `player_profile/` – `service.py`: Spielerprofil aus importierten und analysierten Partien (nur eigene Züge). Heißt nicht `profile/`, weil das ein Modul der Standardbibliothek verdecken würde. `records.py`: Rating-Verlauf, Siege/Remis/Niederlagen (gesamt, pro Farbe, pro Modus), Serien, Rekorde und Eröffnungsfamilien aus allen importierten Partien (Issue #81; Familie = Name bis zum Doppelpunkt bzw. bis zum ersten Wort wie Opening/Defense/Game). `daily.py`: Tagesplan (`GET /api/daily`) aus fälligen eigenen Puzzles, dem am häufigsten übersehenen Motiv und weiteren Lichess-Puzzles; „heute“ = lokaler Kalendertag.
- `api/` – FastAPI, liefert `openapi.json` für `contracts/`: `main.py` (`create_app`, migriert die DB beim Start), `schemas.py` (Pydantic-Modelle in Vertragsform, camelCase), `imports.py`, `games.py`, `analysis.py`, `puzzles.py`, `profile.py`, `bot.py`, `daily.py`, `explain.py` (Endpunkte). Tests in `tests/test_api.py` vergleichen die Antworten mit `contracts/fixtures/`; `tests/test_contract.py` vergleicht das generierte Schema inhaltlich mit `contracts/openapi.json` (nur implementierte Endpunkte, Titel/Beschreibungen und `$ref`/`allOf`-Form werden ignoriert).
- `explain/` – Erklärungsschicht: `facts.py` (Fakten eines Zugs nur aus der gespeicherten Analyse, erlaubte Züge; dazu per python-chess, welche Figur zieht, was sie schlägt, Schach/Matt und die Materialbilanz am Ende der Linien), `providers.py` (Claude über das `anthropic`-SDK, Standard `claude-haiku-5-5` (ein Bruchteil eines Cents pro Erklärung), anderes Modell per `CHESS_COACH_CLAUDE_MODEL`; Effort `low`, Server-Fallback bei Ablehnung nur für Modelle, die ihn haben (nicht Haiku); oder Ollama über `POST /api/chat`, das bei Bedarf selbst gestartet wird (`ollama serve`, versteckt) und das Modell 30 Minuten nach der letzten Antwort wieder entlädt; `think: false`, `keep_alive` als Zahl, wenn ohne Einheit; `POST /api/explain/warmup` lädt das Modell vorab im Hintergrund, `warm_up` nur bei Ollama; Auswahl per `CHESS_COACH_EXPLAIN_PROVIDER`), `check.py` (jeder eindeutig als Zug erkennbare Text-Token muss in den Engine-Linien stehen; reine Felder wie `e5` werden nicht geprüft; ein direkt daneben genanntes Figurenwort muss zur Figur im Zug passen, z. B. nicht „Springerzug Qf6“), `service.py` (Prompt: höchstens zwei kurze Sätze, sofort konkret, ohne Prozentzahlen; längere Antworten werden nach zwei Sätzen abgeschnitten (`MAX_SENTENCES`), auch beim Streamen; Migration 0012 hat die alten, langen Erklärungen gelöscht; ein Wiederholungsversuch, Cache in `explanations` pro Partie, Halbzug, Anbieter und Modell; `explain_move_stream` für `POST …/explanation/stream` gibt Satz für Satz als Server-Sent Events aus, jeder Satz erst nach der Prüfung, bei einem Fehler `reset` und normaler Wiederholung; nur Ollama streamt wirklich, Claude kommt in einem Stück). Tests rufen nie ein echtes Modell auf (`conftest.py`).
- `openings/` – Eröffnungsnamen (Issue #73): `book.py` lädt die Lichess-Eröffnungsliste (CC0, `scripts/download-openings.sh` → `data/openings/*.tsv`, `CHESS_COACH_OPENINGS_DIR`) und findet die tiefste benannte Stellung einer Partie (EPD, also auch Zugumstellungen); `games.py` benennt Partien beim Import und ältere einmal beim Start (Hintergrund-Thread), Spalten `opening_line`/`opening_named_at`. Ohne Liste bleibt der Chess.com-Name. `theory.py` setzt jede benannte Linie mit Stockfish bis 20 Halbzüge fort (bester Zug pro Stellung über den Bewertungs-Cache mit den Analyse-Einstellungen, Tabelle `opening_theory`, einmal pro Linie, im Hintergrund beim Start und nach jedem Import; `CHESS_COACH_OPENING_THEORY=0` schaltet es ab, in Tests per `conftest.py` aus); im Vertrag `book: false`. Tests nutzen `tests/openings/mini.tsv`.
- `db/` – SQLAlchemy-Modelle (`models.py`) und Engine/Session (`session.py`)
- `migrations/` – Alembic-Migrationen; jede Modelländerung braucht eine (Test `test_migrations_match_models` prüft das)

Konfiguration: Umgebungsvariablen, beim Start ergänzt aus `backend/.env` (Vorlage: `.env.example`, u. a. `STOCKFISH_PATH`).

CORS: Die Web-App auf Vercel ruft das Backend im Browser unter `http://127.0.0.1:8000` auf. Erlaubt sind nur ihre Produktions-Domain und Preview-URLs (`add_cors` in `api/main.py`, änderbar per `CHESS_COACH_CORS_ORIGINS`/`CHESS_COACH_CORS_ORIGIN_REGEX`), inklusive Chromes Private-Network-Preflight.

Datenbank: SQLite über SQLAlchemy 2.0 (siehe `docs/decisions.md`); DB-Modelle getrennt von den Pydantic-Schemas der API. Die DB-Datei liegt nicht im Repo (`backend/data/`, per `CHESS_COACH_DB_URL` änderbar). Zeiten werden als naive UTC gespeichert. Partien speichern Weiß/Schwarz als Username + Rating; `players` enthält nur die importierten Accounts.

## Datenquellen

- **Chess.com Published-Data API:** öffentlich, nur lesend. Monatsarchive pro Spieler (PGN mit Uhrzeiten, Zeitkontrolle, Ergebnis, Ratings). Archive **nacheinander** abrufen, nie parallel. Einen aussagekräftigen User-Agent setzen (Kontakt optional über `CHESS_COACH_CONTACT`). Alles lokal cachen.
- **Lichess Puzzle-DB** (CSV, CC0): FEN, Lösungszüge, Rating, Themen. Der erste Lösungszug ist der Gegnerzug. Download über `scripts/`.
- **Lichess Opening Explorer, Tablebase (API), Eröffnungsliste (CC0)** für Eröffnungsnamen und Endspiele.

## Analyse-Pipeline

1. **Bewertung:** jede Stellung mit Stockfish über UCI (`python-chess`), feste Tiefe oder Knotenzahl, MultiPV 2–3. Cache pro (FEN + Einstellungen) in der DB. Läuft als Hintergrundjob.
2. **Klassifikation:** über den Verlust an Gewinnwahrscheinlichkeit (Centipawns → logistische Kurve), nicht über rohe Centipawns. Stufen: Ungenauigkeit, Fehler, Patzer. Dazu ein Genauigkeitswert pro Partie. Formeln und Schwellen: `docs/analysis-notes.md` (vor der Umsetzung gegen den Lichess-Quellcode prüfen).
3. **Tagging:** Spielphase, Taktikmotiv (Vorlage: `lichess-puzzler`), übersehene Taktik, Abweichung vom Eröffnungsbaum, Zeitverbrauch pro Zug.
4. **Kritische Momente:** 3–5 Wendepunkte pro Partie und eine Bewertungskurve.
5. **Spielerprofil:** Fehlerquote nach Phase, häufige Motive, schwache Eröffnungen, Zeitnot, Genauigkeit über die Zeit.
6. **Training:** Daily-Aufgaben, eigene Patzer als Puzzles mit Spaced Repetition, Puzzle-Rating (Glicko o. ä.).
7. **Erklärungsschicht (zuletzt):** LLM formuliert nur. Eingabe sind strukturierte Fakten, jeder genannte Zug wird gegen Regeln und Engine-Linien geprüft. Umschaltbar zwischen Claude-API und lokalem Ollama (`docs/decisions.md`), umgesetzt in `explain/`.

## Vertrag

- Die API-Form ist in `contracts/openapi.json` festgelegt. Neue Felder oder Endpunkte zuerst als PR in `contracts/`, erst danach implementieren.
- `openapi.json` wird aus FastAPI generiert. Die Antworten müssen zu `contracts/fixtures/` passen, denn Web arbeitet damit.

## Regeln

- Engine-Binaries und Netze nie ins Repo; Pfade kommen aus `.env` bzw. der Konfiguration.
- Engine-Prozesse sauber beenden (Context Manager), keine Zombie-Prozesse.
- Tests ohne echte Netzaufrufe: Chess.com und Lichess mocken, gespeicherte PGNs aus `contracts/fixtures/` nutzen.
