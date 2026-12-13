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
cargo test --release -- --ignored   # tiefe Perft-Tests
cargo fmt --check                   # Format
cargo clippy --all-targets -- -D warnings   # Lint (wie in der CI)
```

## Aufbau

- `src/lib.rs` – die Engine als Bibliothek (Name, Version, Module), damit Tests alles direkt aufrufen können
- `src/types.rs` – `Color`, `PieceKind`, `Piece`, `Square` (a1 = 0, b1 = 1 … h8 = 63)
- `src/bitboard.rs` – `Bitboard`: Feldmenge als `u64`, Bit n = Feld n; Mengenoperationen, Iteration ab a1
- `src/board.rs` – `Board`: reine Bitboards (eins pro Figurenart, eins pro Farbe), dazu Zugrecht, Rochaderechte, En-passant-Feld, Zugzähler. `from_fen` meldet Fehler mit Grund (`FenError`), prüft genau einen König pro Seite und keine Bauern auf Reihe 1/8; Zugzähler dürfen fehlen. `to_fen` schreibt immer alle sechs Felder. `make_move` gibt ein neues Brett zurück (Copy-Make; Zurücknehmen = altes Brett behalten) und pflegt En passant, Rochade-Turm, Umwandlung, Rochaderechte (auch beim Schlagen eines Eckturms) und Zähler. `is_attacked` rechnet vom Feld rückwärts, `in_check`, `king_square`. Rochaderechte aus dem FEN ohne Turm in der Ecke werden nicht verworfen, die Zuggenerierung prüft den Turm.
- `src/attacks.rs` – Angriffsmengen: Springer, König, Bauer als Tabellen (zur Compile-Zeit per `const fn`), Läufer/Turm/Dame per Strahl bis zur ersten Figur (später ggf. Magic Bitboards, gleiche Schnittstelle)
- `src/moves.rs` – `Move` (von, nach, Umwandlung, `MoveKind`: normal, Doppelschritt, en passant, Rochade als Königszug e1g1), Ausgabe in UCI-Notation
- `src/movegen.rs` – `legal_moves`: pseudo-legale Züge, dann jeder ausgeführt und verworfen, wenn der eigene König angegriffen ist (einfach statt schnell); `perft`, `divide` (Zählung pro erstem Zug zur Fehlersuche), `parse_uci`
- `tests/perft.rs` – Perft der sechs CPW-Stellungen; die tiefen Werte (`deep`, bis 15,8 Mio. Knoten, ~30 s im Debug-Build) sind `#[ignore]`, einmal in der CI bestätigt (PR #115)
- `src/eval.rs` – Bewertung in Centipawns aus Sicht der Seite am Zug: Material (100/320/330/500/900) plus Boni aus einfachen Regeln (Zentrum für Leichtfiguren/Dame, Bauernvormarsch, Turm auf der 7., König hinten im Mittelspiel, im Endspiel ins Zentrum; Übergang über die Spielphase). Selbst geschrieben, keine fremden Tabellen.
- `src/search.rs` – Negamax mit Alpha-Beta, Quiescence (Schlagzüge/Umwandlungen, im Schach alle Ausweichzüge), MVV-LVA-Sortierung, iterative Vertiefung; Grenzen aus `go` (`Limits`: depth, nodes, movetime, Uhr mit Restzeit ÷ 30 + halbes Inkrement, höchstens halbe Uhr, minus 30 ms). Matt als `MATE - Halbzüge`, gemeldet als `score mate N`. Wiederholungen seit dem letzten irreversiblen Zug (Partieverlauf + aktuelle Variante) zählen als Remis, ebenso die 50-Züge-Regel. Mit Uhr startet nach halbem Budget keine neue Tiefe (`soft_limit`).
- `src/zobrist.rs` – Zobrist-Schlüssel (SplitMix64, fester Startwert, zur Compile-Zeit); das Brett hält `hash()` per XOR aktuell (ohne Zugzähler), Test vergleicht in Perft-Bäumen mit Neuberechnung
- `src/tt.rs` – Transpositionstabelle: Score, Schranke (exakt/unten/oben), bester Zug; 2^18 Plätze, immer ersetzen, Mattwerte relativ zur Stellung; bleibt zwischen Zügen, `ucinewgame` leert sie
- `src/uci.rs` – UCI-Protokoll: `go` startet die Suche in einem eigenen Thread, `stop`/`isready` gehen währenddessen; pro Tiefe eine `info`-Zeile, dann `bestmove` (ohne legalen Zug `0000`). `uci`, `isready`, `ucinewgame`, `position startpos|fen … moves …`, `go`, `stop`, `quit`, dazu `d` (Brett anzeigen). Unbekannte Befehle und kaputte `position`-Zeilen werden ignoriert (mit `info string`). Ausgabe in ein beliebiges `Write` hinter einem Mutex, Tests nutzen einen Puffer. Bei Eingabeende läuft eine begrenzte Suche zu Ende. `position … moves …` liefert auch den Partieverlauf (Hashes) für die Wiederholungserkennung.
- `src/main.rs` – das Programm: nur `uci::run()` (Schleife über stdin/stdout)
- `tests/uci_process.rs` – startet das echte Programm und spricht UCI über die Pipes
- `Cargo.toml` – Release-Profil auf Geschwindigkeit (`lto`, `codegen-units = 1`, `panic = "abort"`)

## Test-Strategie

1. **Perft zuerst:** Die Zuggenerierung muss bei Standardstellungen (Startstellung, „Kiwipete“ u. a.) bis zu festen Tiefen die bekannten Knotenzahlen treffen. Die Referenzwerte aus dem Chess Programming Wiki übernehmen und die Quelle im Test vermerken. Langsame, tiefe Perft-Tests mit `#[ignore]` markieren.
2. **UCI-Tests:** `uci`, `isready`, `position … moves …`, `go depth/movetime/wtime…`, `stop`, `quit` korrekt behandeln. Die Engine liefert immer einen legalen `bestmove`.
3. **Spielstärke:** Workflow `engine-match` (nur von Hand: Actions → engine-match → Run workflow, oder `gh workflow run engine-match.yml -f levels="1320 1600"`). Er baut die Engine im Release-Modus, lädt Stockfish (`scripts/download-stockfish.sh`) und spielt mit `scripts/engine-match.py` (python-chess statt cutechess/fastchess, nichts weiter zu installieren) gegen Stockfish mit `UCI_LimitStrength`/`UCI_Elo`: pro Stufe 10 feste Eröffnungen mit beiden Farben, Standard 10 s + 0,1 s. Ergebnis als Tabelle in der Job-Zusammenfassung (Elo-Schätzung auf Stockfishs UCI_Elo-Skala, grob), Partien als PGN-Artefakt. Jede Suchänderung zuerst messen, dann übernehmen.

## Gemessene Spielstärke

Workflow `engine-match`, Stockfish 19 mit `UCI_LimitStrength`, 10 s + 0,1 s pro Partie, 10 Eröffnungen mit beiden Farben pro Stufe. Elo auf Stockfishs UCI_Elo-Skala (nicht Chess.com), bei 20 Partien pro Stufe grob (±100 und mehr).

| Datum | Stand | gegen 1320 | gegen 1600 | gegen 1900 | Schätzung |
|---|---|---|---|---|---|
| 2026-12-12 | #118 (TT, Wiederholungen) | 20/20 | 13/20 (+12 =2 −6) | 6,5/20 (+4 =5 −11) | ≈ 1770 |
| 2026-12-13 | #126 (Killer/History, PVS, Null-Move, LMR) | – | 12,5/20 (+10 =5 −5) | 9/20 (+7 =4 −9), gegen 2200: 6/20 | ≈ 1855 (Vergleichslauf alter Stand am selben Tag: ≈ 1770) |

Keine Abstürze, illegalen Züge oder Zeitüberschreitungen. Bei je 60 Partien liegt der Messfehler um ±70; ein Unterschied zählt erst, wenn er auf allen Stufen in dieselbe Richtung zeigt. Neue Zeilen nach jeder Suchänderung ergänzen.

Mit begrenzter Suchtiefe (`own_depth`, je 60 Partien gegen 1320/1600/1900, 2026-12-12): Tiefe 1 ≈ 1230, 2 ≈ 1510, 3 ≈ 1520, 4 ≈ 1740, 5 ≈ 1705, 6 ≈ 1645. Ab Tiefe 4 liegt alles im Rauschen der vollen Stärke, weil die Engine bei dieser Bedenkzeit kaum tiefer kommt. Daraus leiten sich die Bot-Stufen im Backend ab (`backend/analysis/own_engine.py`, `STRENGTH`).

## Grober Fahrplan

Brettdarstellung → legale Zuggenerierung (Perft grün) → UCI-Grundgerüst → Alpha-Beta + Quiescence → Bewertungsfunktion → Transposition Table, Zugsortierung, Zeitmanagement.
