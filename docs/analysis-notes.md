# Analyse: Formeln und Schwellen

> **Status: zu prüfen.** Die Werte unten stammen aus dem Gedächtnis und sind noch nicht gegen die Quelle verifiziert. Vor der Implementierung im Lichess-Quellcode (`lila`, Module für Gewinnwahrscheinlichkeit und Genauigkeit) und in der Lichess-Doku nachsehen und diese Datei mit Link und Datum aktualisieren.

## Gewinnwahrscheinlichkeit

Centipawns werden über eine logistische Kurve in eine Gewinnwahrscheinlichkeit umgerechnet (0–100 %). Vermutete Lichess-Form:

```
win% = 50 + 50 * (2 / (1 + exp(-k * cp)) - 1)     # k ≈ 0.00368 (zu prüfen)
```

Mattbewertungen werden vorher auf einen großen cp-Wert begrenzt (Wert zu prüfen).

## Zugklassifikation

Maßgeblich ist der Verlust an Gewinnwahrscheinlichkeit aus Sicht des Ziehenden. Es gibt drei Stufen: Ungenauigkeit, Fehler, Patzer. **Die Schwellen sind noch nicht festgelegt**, Lichess-Werte nachschlagen.

## Genauigkeit pro Partie (geprüft 2026-12-09)

Quelle: `lila`, `modules/analyse/src/main/AccuracyPercent.scala`.

- Pro Zug, mit `winDiff = winBefore - winAfter` aus Sicht des Ziehenden (in %):
  `raw = 103.1668100711649 * exp(-0.04354415386753951 * winDiff) - 3.166924740191411`, Ergebnis `raw + 1`, begrenzt auf 0–100. Wird die Stellung nicht schlechter, ist das Ergebnis 100.
- Pro Partie: gleitende Fenster (Größe `(n-1)/10`, begrenzt auf 2–8). Gewicht jedes Fensters = Standardabweichung der Gewinnwahrscheinlichkeiten (begrenzt auf 0.5–12). Genauigkeit = Mittelwert aus gewichtetem Mittel und harmonischem Mittel.
- Die Umrechnung cp → Gewinnwahrscheinlichkeit (`WinPercent`) steckt nicht in `lila`, sondern in der Bibliothek `scalachess` (`chess.eval.WinPercent`). Die Konstante oben ist dort noch nicht geprüft.
- Die Schwellen für die Klassifikation (früher `Advice.scala`) wurden unter dem alten Pfad nicht gefunden. Sie sind noch offen.

## Engine-Einstellungen (Startwerte, anpassbar)

- MultiPV 2–3
- Feste Tiefe **oder** feste Knotenzahl pro Stellung (Knoten sind reproduzierbarer über Rechner hinweg)
- Cache-Schlüssel: FEN + Engine-Version + Einstellungen
