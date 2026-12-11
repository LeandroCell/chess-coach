# engine/ – eigene Schach-Engine (Rust)

Ergänzt die Root-`CLAUDE.md`. Eigenständiger Lernstrang; immer nur eine Person arbeitet daran, die andere reviewt. Diese Session ändert **nur Dateien in `engine/`**.

Branches: `e/<thema>`.

**Besitzer:** Leandro (Person A), Justin reviewt (`docs/decisions.md`). Aufgaben: Abschnitt „Engine-Strang“ in `docs/roadmap.md`.

## Grundregeln

- **Ausschließlich UCI** über stdin/stdout. Keine andere Schnittstelle, kein HTTP.
- **Keine Abhängigkeit** zu `backend/` oder `web/`, kein Import von dort und kein Zugriff darauf. Eingebunden wird die Engine später wie Stockfish, als externer UCI-Prozess.
- Wird **nicht für die Analyse** benutzt, nur als zusätzlicher Gegner.
- Lernprojekt: Zuggenerierung und Bewertung selbst schreiben. Keine fertige Schachbibliothek als Kern und keinen Code oder keine Netze aus Stockfish (GPL, und der Lerneffekt wäre weg). Entscheidungen kurz erklären.

## Befehle

> Leandros Windows-Laptop: rustup (MSVC) ist installiert, aber ohne Visual-Studio-Linker, und die Anwendungssteuerung blockiert unsignierte Programme. `cargo fmt` und `cargo clippy --all-targets` laufen lokal, `cargo test` nur in der CI.
>
> Aus `engine/` heraus ausführen. Rust stable, Edition 2024, keine Abhängigkeiten. Die CI (`.github/workflows/engine.yml`) führt `fmt`, `clippy --all-targets` und `test` aus.

```bash
cargo build --release
cargo test                          # inkl. Perft-Tests
cargo fmt --check                   # Format
cargo clippy --all-targets -- -D warnings   # Lint (wie in der CI)
```

## Aufbau

- `src/lib.rs` – die Engine als Bibliothek (Name, Version, Module), damit Tests alles direkt aufrufen können
- `src/types.rs` – `Color`, `PieceKind`, `Piece`, `Square` (a1 = 0, b1 = 1 … h8 = 63)
- `src/bitboard.rs` – `Bitboard`: Feldmenge als `u64`, Bit n = Feld n; Mengenoperationen, Iteration ab a1
- `src/board.rs` – `Board`: reine Bitboards (eins pro Figurenart, eins pro Farbe), dazu Zugrecht, Rochaderechte, En-passant-Feld, Zugzähler. `from_fen` meldet Fehler mit Grund (`FenError`), prüft genau einen König pro Seite und keine Bauern auf Reihe 1/8; Zugzähler dürfen fehlen. `to_fen` schreibt immer alle sechs Felder. Rochaderechte werden nicht gegen König-/Turmstellung geprüft (kommt mit der Zuggenerierung).
- `src/main.rs` – das Programm, später nur die UCI-Schleife über stdin/stdout
- `Cargo.toml` – Release-Profil auf Geschwindigkeit (`lto`, `codegen-units = 1`, `panic = "abort"`)

## Test-Strategie

1. **Perft zuerst:** Die Zuggenerierung muss bei Standardstellungen (Startstellung, „Kiwipete“ u. a.) bis zu festen Tiefen die bekannten Knotenzahlen treffen. Die Referenzwerte aus dem Chess Programming Wiki übernehmen und die Quelle im Test vermerken. Langsame, tiefe Perft-Tests mit `#[ignore]` markieren.
2. **UCI-Tests:** `uci`, `isready`, `position … moves …`, `go depth/movetime/wtime…`, `stop`, `quit` korrekt behandeln. Die Engine liefert immer einen legalen `bestmove`.
3. **Spielstärke:** Partien gegen Stockfish mit begrenzter Stärke (`UCI_LimitStrength`/`UCI_Elo`) z. B. mit `cutechess-cli` oder `fastchess` (Werkzeug noch zu wählen), daraus die Elo abschätzen. Jede Suchänderung zuerst messen, dann übernehmen.

## Grober Fahrplan

Brettdarstellung → legale Zuggenerierung (Perft grün) → UCI-Grundgerüst → Alpha-Beta + Quiescence → Bewertungsfunktion → Transposition Table, Zugsortierung, Zeitmanagement.
