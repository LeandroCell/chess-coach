# contracts/ – Schnittstelle Backend ↔ Web

Änderungen nur per PR: beide stimmen inhaltlich zu, Leandro gibt frei (siehe `CODEOWNERS`).

- `openapi.json`: **Vertrag v1, Entwurf.** Er ist von Hand geschrieben, bis das Backend ihn aus FastAPI erzeugt. Ab dann wird er generiert, und Abweichungen zum Entwurf werden als Vertrags-PR besprochen.
- `fixtures/`: Beispielantworten im Vertragsformat. Web arbeitet dagegen, solange das Backend fehlt. Backend-Tests können sie als erwartete Ausgabe nutzen.

## Fixtures

| Datei | Schema | Endpunkt |
|---|---|---|
| `game-0001.pgn` | – | Chess.com-PGN mit `%clk` (Eingabe für den Importer) |
| `games-list.json` | `GameList` | `GET /api/games` |
| `game-0001-detail.json` | `GameDetail` | `GET /api/games/{id}` |
| `game-0001-analysis.json` | `GameAnalysis` | `GET /api/games/{id}/analysis` |
| `analysis-status-running.json` | `AnalysisStatus` | `GET /api/games/{id}/analysis/status` |
| `evaluate-startpos.json` | `PositionEvaluation` | `POST /api/evaluate` (Startstellung; Wert und Tiefe von Hand gesetzt) |
| `import-job-running.json` | `ImportJob` | `POST /api/imports`, `GET /api/imports/{id}` |
| `puzzle-next.json` | `Puzzle` | `GET /api/puzzles/next` |
| `puzzle-attempt-*.json` | `PuzzleAttemptResult` | `POST /api/puzzles/{id}/attempt` |
| `puzzle-rating.json` | `PuzzleRating` | `GET /api/puzzles/rating` |

**Wichtig:** Die Partie (Blackburne-Kostić-Falle, 14 Halbzüge, endet mit Matt) ist echt spielbar. Züge, FENs, SAN und Hauptvarianten wurden mit `chess.js` erzeugt und geprüft. Die **Bewertungen, Klassifikationen und Genauigkeitswerte sind aber von Hand gesetzt** und nur plausibel, keine echte Stockfish-Ausgabe. Sie dienen nur zum Bauen der Oberfläche. Usernamen und Link sind Platzhalter.

Alle JSON-Fixtures wurden gegen die Schemas in `openapi.json` validiert.

## Konventionen

- Bewertungen (`Eval`) immer aus Sicht von Weiß: `cp` oder `mate`. `mate: 0` heißt, die Seite am Zug ist matt.
- `winPercent` = Gewinnwahrscheinlichkeit von Weiß (0–100), `winPercentLoss` = Verlust für den Ziehenden.
- `lines` eines Zugs gehören zur Stellung **vor** dem Zug (damit Retry-Modus und „bester Zug“-Pfeil funktionieren).
- Züge im UCI-Format (`e2e4`) für die Logik, SAN (`e4`) nur für die Anzeige.
- Puzzle: `fen` ist die Stellung **vor** dem Gegnerzug, `opponentMove` spielt das Frontend automatisch, danach ist der Spieler dran.
