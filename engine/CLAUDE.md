# engine/ – eigene Schach-Engine (Rust)

Ergänzt die Root-`CLAUDE.md`. Eigenständiger Lernstrang; immer nur eine Person arbeitet daran, die andere reviewt. Diese Session ändert **nur Dateien in `engine/`**.

Branches: `e/<thema>`.

**Besitzer:** noch offen (`docs/decisions.md`). Solange niemand eingetragen ist, hier nichts umsetzen, nur auf Nachfrage erklären oder planen. Aufgaben: Abschnitt „Engine-Strang“ in `docs/roadmap.md`.

## Grundregeln

- **Ausschließlich UCI** über stdin/stdout. Keine andere Schnittstelle, kein HTTP.
- **Keine Abhängigkeit** zu `backend/` oder `web/`, kein Import von dort und kein Zugriff darauf. Eingebunden wird die Engine später wie Stockfish, als externer UCI-Prozess.
- Wird **nicht für die Analyse** benutzt, nur als zusätzlicher Gegner.
- Lernprojekt: Zuggenerierung und Bewertung selbst schreiben. Keine fertige Schachbibliothek als Kern und keinen Code oder keine Netze aus Stockfish (GPL, und der Lerneffekt wäre weg). Entscheidungen kurz erklären.

## Befehle

> Noch kein Code vorhanden. Befehle gelten, sobald `Cargo.toml` existiert. Aus `engine/` heraus ausführen.

```bash
cargo build --release
cargo test                          # inkl. Perft-Tests
cargo fmt --check                   # Format
cargo clippy -- -D warnings         # Lint
```

## Test-Strategie

1. **Perft zuerst:** Die Zuggenerierung muss bei Standardstellungen (Startstellung, „Kiwipete“ u. a.) bis zu festen Tiefen die bekannten Knotenzahlen treffen. Die Referenzwerte aus dem Chess Programming Wiki übernehmen und die Quelle im Test vermerken. Langsame, tiefe Perft-Tests mit `#[ignore]` markieren.
2. **UCI-Tests:** `uci`, `isready`, `position … moves …`, `go depth/movetime/wtime…`, `stop`, `quit` korrekt behandeln. Die Engine liefert immer einen legalen `bestmove`.
3. **Spielstärke:** Partien gegen Stockfish mit begrenzter Stärke (`UCI_LimitStrength`/`UCI_Elo`) z. B. mit `cutechess-cli` oder `fastchess` (Werkzeug noch zu wählen), daraus die Elo abschätzen. Jede Suchänderung zuerst messen, dann übernehmen.

## Grober Fahrplan

Brettdarstellung → legale Zuggenerierung (Perft grün) → UCI-Grundgerüst → Alpha-Beta + Quiescence → Bewertungsfunktion → Transposition Table, Zugsortierung, Zeitmanagement.
