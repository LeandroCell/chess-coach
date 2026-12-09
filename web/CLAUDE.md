# web/ – Person B (Justin): Spielen & Trainieren

Ergänzt die Root-`CLAUDE.md`. Diese Session ändert **nur Dateien in `web/`**. Änderungen an `contracts/`, `backend/`, `engine/` oder Root-Dateien nur vorschlagen.

Branches: `b/<thema>`.

**Nächste Aufgabe:** erste offene `B:`-Aufgabe der aktuellen Phase in `docs/roadmap.md`.

## Stack

React + TypeScript + Vite, `chessground` (Brett), `chess.js` (Regeln), `vitest`, `eslint`, `prettier`. Paketmanager: `pnpm` (Lockfile nur in `web/`).

## Befehle

> Alles aus `web/` heraus ausführen. TypeScript ist bewusst auf `~6.0` gepinnt: `typescript-eslint` unterstützt TS 7 noch nicht (Peer `<6.1.0`). Hochziehen, sobald es das tut.

```bash
pnpm install          # Abhängigkeiten
pnpm dev              # Vite-Dev-Server
pnpm test             # vitest
pnpm lint             # eslint
pnpm format           # prettier
pnpm gen:api          # TS-Typen aus ../contracts/openapi.json erzeugen (openapi-typescript)
pnpm build            # Typecheck + Build; muss vor dem PR grün sein
```

Die Skriptnamen in `package.json` beim Anlegen genau so wählen.

## Vertrag und Fixtures

- Typen werden **nur generiert** aus `contracts/openapi.json`, nie von Hand nachgebaut. Ein Vertragsbruch fällt dann beim Build auf.
- Solange ein Endpunkt im Backend fehlt, gegen `contracts/fixtures/` arbeiten (z. B. Mock-Schicht, die Fixture-JSON liefert). Umschalten auf die echte API per Env-Variable.
- Fehlt ein Feld, zuerst eine Vertragsänderung vorschlagen, nicht im Frontend erfinden.

## Funktionen

- Brett und PGN-Wiedergabe
- Analyse-Ansicht mit Bewertungskurve und Wendepunkten
- Retry-Modus: an der Fehlerstelle den besseren Zug selbst finden
- Puzzle-Modus mit Rating
- Bot-Spiel mit einstellbarer Stärke (Stockfish, Maia, später eigene Engine)
- Dashboard mit Profil und Daily-Aufgaben

## Puzzle-Besonderheit

Bei Lichess-Puzzles ist der **erste Zug der Lösung der Gegnerzug**, der die Aufgabe auslöst. Das Frontend spielt ihn automatisch (kurz animiert) von der FEN aus ab. Erst danach ist der Spieler dran. Die Brettausrichtung folgt der Seite, die nach diesem Zug am Zug ist.

## Regeln

- Keine Schachlogik selbst schreiben: Legalität über `chess.js`, Bewertungen kommen nur vom Backend.
- Keine Funktion, die laufende Chess.com-Partien liest oder Züge live vorschlägt (Root-Leitplanke 2).
- Tests mit `vitest` für Logik (Puzzle-Ablauf, Retry, Kurvendaten); UI-Komponenten schlank halten.
