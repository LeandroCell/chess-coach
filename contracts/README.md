# contracts/ – Schnittstelle Backend ↔ Web

Änderungen nur per PR: beide stimmen inhaltlich zu, Leandro gibt frei (siehe `CODEOWNERS`).

- `openapi.json`: **Vertrag v2, Entwurf** (v1 plus Spielphase, Zeitnot und Motiv-Tags in der Analyse, dazu das Spielerprofil `GET /api/profile`). Ergänzt um den Bot-Zug `POST /api/bot/move` und die Hauptvariante `pv` bei `POST /api/evaluate` (Issue #37) sowie den Tagesplan `GET /api/daily`, Erklärungen von Zügen in Worten und den Puzzle-Verlauf (`GET /api/puzzles/history`, `POST /api/puzzles/{id}/give-up`, optionale Felder `hintsUsed`/`misses`/`seconds` im Versuch; Issues #79, #80). Er ist von Hand geschrieben, bis das Backend ihn aus FastAPI erzeugt. Ab dann wird er generiert, und Abweichungen zum Entwurf werden als Vertrags-PR besprochen.
- `fixtures/`: Beispielantworten im Vertragsformat. Web arbeitet dagegen, solange das Backend fehlt. Backend-Tests können sie als erwartete Ausgabe nutzen.

## Fixtures

| Datei | Schema | Endpunkt |
|---|---|---|
| `game-0001.pgn` | – | Chess.com-PGN mit `%clk` (Eingabe für den Importer) |
| `games-list.json` | `GameList` | `GET /api/games` |
| `game-0001-detail.json` | `GameDetail` | `GET /api/games/{id}` |
| `game-0001-analysis.json` | `GameAnalysis` | `GET /api/games/{id}/analysis` |
| `analysis-status-running.json` | `AnalysisStatus` | `GET /api/games/{id}/analysis/status` |
| `evaluate-startpos.json` | `PositionEvaluation` | `POST /api/evaluate` (Startstellung; Wert, Tiefe, Hauptvariante `pv` und `lines` von Hand gesetzt; mehr Linien mit `multipv` bis 5, Issue #61) |
| `daily.json` | `DailyPlan` | `GET /api/daily` (Zahlen von Hand gesetzt) |
| `move-explanation.json` | `MoveExplanation` | `POST /api/games/{id}/moves/{ply}/explanation` (Text von Hand geschrieben) |
| `bot-move.json` | `BotMove` | `POST /api/bot/move` (Zug von Hand gesetzt) |
| `bot-engines.json` | `BotEngines` | `GET /api/bot/engines` (beide verfügbar; Maia bis ≈ 1725 Elo) |
| `import-job-running.json` | `ImportJob` | `POST /api/imports`, `GET /api/imports/{id}` |
| `puzzle-next.json` | `Puzzle` | `GET /api/puzzles/next` |
| `puzzle-attempt-*.json` | `PuzzleAttemptResult` | `POST /api/puzzles/{id}/attempt`, `POST /api/puzzles/{id}/give-up` (wie `failed`) |
| `puzzle-history.json` | `PuzzleHistory` | `GET /api/puzzles/history` (Werte von Hand gesetzt) |
| `puzzle-rating.json` | `PuzzleRating` | `GET /api/puzzles/rating` |
| `profile.json` | `PlayerProfile` | `GET /api/profile` (alle Zahlen von Hand gesetzt, in sich stimmig) |

**Wichtig:** Die Partie (Blackburne-Kostić-Falle, 14 Halbzüge, endet mit Matt) ist echt spielbar. Züge, FENs, SAN und Hauptvarianten wurden mit `chess.js` erzeugt und geprüft. Die **Bewertungen, Klassifikationen und Genauigkeitswerte sind aber von Hand gesetzt** und nur plausibel, keine echte Stockfish-Ausgabe. Sie dienen nur zum Bauen der Oberfläche. Usernamen und Link sind Platzhalter.

Die v2-Felder in `game-0001-analysis.json` (`phase`, `inTimeTrouble`, `missedMotifs`, `phases`, `timeTrouble`) sind mit der Backend-Logik aus dieser Partie berechnet: Nach 14 Halbzügen ist noch Eröffnung, es gibt keine Zeitnot, und in den Hauptvarianten der Fehlerzüge erkennt das Backend kein Motiv. Beispiele mit Motiven zeigt `profile.json`.

Alle JSON-Fixtures wurden gegen die Schemas in `openapi.json` validiert.

## Konventionen

- Streaming: `POST /api/games/{gameId}/moves/{ply}/explanation/stream` antwortet mit Server-Sent Events (`sentence`, `reset`, `done`, `error`, Beschreibung im Vertrag). Mit `fetch` lesen, `EventSource` kann kein POST. Keine Fixture-Datei, die Form von `done` ist `move-explanation.json`.

- Ratings: Puzzle-Schwierigkeit und Puzzle-Rating sind auf der Lichess-Skala; `chesscomEstimate` ist derselbe Wert grob auf der Chess.com-Skala (ChessGoals-Tabelle, Issue #62). Bot-Elo ist Chess.com-Skala.
- `Opening`: Name, ECO und Buchlinie (`line`) aus der Lichess-Eröffnungsliste (CC0), sobald `scripts/download-openings.sh` gelaufen ist; tiefste benannte Stellung der Partie gewinnt, Zugumstellungen eingeschlossen. Sonst der grobe Chess.com-Name und `line: []` (Issue #73). Jeder Halbzug in `line` hat `book`: `true` aus der Liste, `false` für die Fortsetzung mit der Stockfish-Hauptvariante bis 20 Halbzüge (Issue #73; wird pro Eröffnung einmal berechnet und kann anfangs fehlen).

- Bewertungen (`Eval`) immer aus Sicht von Weiß: `cp` oder `mate`. `mate: 0` heißt, die Seite am Zug ist matt.
- `winPercent` = Gewinnwahrscheinlichkeit von Weiß (0–100), `winPercentLoss` = Verlust für den Ziehenden.
- `lines` eines Zugs gehören zur Stellung **vor** dem Zug (damit Retry-Modus und „bester Zug“-Pfeil funktionieren).
- Züge im UCI-Format (`e2e4`) für die Logik, SAN (`e4`) nur für die Anzeige.
- Spielphase pro Zug nach dem Lichess-`Divider`; `phases.middlegameStart`/`endgameStart` = Halbzug des ersten Zugs der Phase, `null`, wenn die Partie sie nicht erreicht.
- `missedMotifs`: Motive in der besten Linie (`lines[0]`) bei Ungenauigkeit, Fehler oder Patzer, sonst leer. Namen wie die Lichess-Puzzle-Themen; unbekannte Namen als Text anzeigen.
- Profil: Zugstatistiken nur aus analysierten Partien und nur aus den eigenen Zügen.
- Puzzle: `fen` ist die Stellung **vor** dem Gegnerzug, `opponentMove` spielt das Frontend automatisch, danach ist der Spieler dran.
- Eigene Puzzles (`source: own-game`) stammen aus eigenen Fehlern und Patzern analysierter Partien. Die Lösung ist ein Zug, sie ändern das Rating nie und kommen per Spaced Repetition wieder. `GET /api/puzzles/next?source=own-game` liefert das am längsten fällige, sonst 404.
- Erklärungen: Ein Sprachmodell formuliert nur die Stockfish-Fakten. Jeder eindeutig als Zug erkennbare Text-Token (Nf3, exd5, O-O, …) ist gegen die Engine-Linien geprüft. Ohne eingerichtetes Modell antwortet der Endpunkt mit 503; dann bleiben die eigenen Textbausteine des Webs.
- Tagesplan: Jede Aufgabe nennt `source` und `theme`. Die Puzzles dazu holt das Web über `GET /api/puzzles/next` mit genau diesen Filtern.
