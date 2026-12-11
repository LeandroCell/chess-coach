# Analyse: Formeln und Schwellen

> **Status: geprüft am 2026-12-10** gegen den Lichess-Quellcode. Geprüfte Stände:
> - `lichess-org/scalachess` @ `19e9ef9f`: `core/src/main/scala/eval.scala` (`WinPercent`, `Eval.Cp`)
> - `lichess-org/lila` @ `fae6e174`: `modules/tree/src/main/Advice.scala` (Klassifikation), `modules/analyse/src/main/AccuracyPercent.scala` (Genauigkeit)
> - `lichess-org/scalalib` @ `d5eceb91`: `lila/src/main/scala/Maths.scala` (Mittelwerte, Standardabweichung)
>
> Alle Werte unten sind die von Lichess. Eigene Festlegungen sind als **eigene Festlegung** markiert.

## Gewinnwahrscheinlichkeit

Bewertungen sind aus Sicht von Weiß. Centipawns werden vorher auf ±1000 begrenzt (`Eval.Cp.CEILING = 1000`).

```
winningChances(cp) = 2 / (1 + exp(-0.00368208 * cp)) - 1        # -1 … +1, cp auf ±1000 begrenzt
winPercent(cp)     = 50 + 50 * winningChances(cp)                # 0 … 100, Gewinnchance Weiß
```

- Die Konstante `0.00368208` stammt aus lichess-org/lila PR #11148 (Kommentar im Code).
- **Matt:** Matt für Weiß (`mate > 0`) zählt wie `+1000` cp, Matt für Schwarz (`mate < 0`) wie `-1000` cp (`WinPercent.fromMate`). `mate = 0` heißt, die Seite am Zug ist matt. Im Vertrag ist die Bewertung aus Sicht von Weiß, daher: Weiß am Zug und matt → `-1000`, Schwarz am Zug und matt → `+1000`.
- Beispiel: `cp = 30` → `winPercent ≈ 52.76` (Fixture: 52.8).

## Zugklassifikation

Maßgeblich ist der Verlust an Gewinnchance **aus Sicht des Ziehenden** zwischen der Stellung vor und nach dem Zug (`Advice.scala`, `CpAdvice`). Lichess rechnet mit `winningChances` (−1 … +1); die Schwellen in Prozentpunkten der `winPercent`-Skala sind halb so groß:

| Stufe | `winningChances`-Verlust ≥ | entspricht `winPercent`-Verlust ≥ |
|---|---|---|
| Patzer (`blunder`) | 0.3 | 15 Prozentpunkte |
| Fehler (`mistake`) | 0.2 | 10 Prozentpunkte |
| Ungenauigkeit (`inaccuracy`) | 0.1 | 5 Prozentpunkte |

Das gilt nur, wenn **beide** Bewertungen Centipawns sind. Ist ein Matt beteiligt, gelten die Matt-Regeln (`MateAdvice`), jeweils aus Sicht des Ziehenden:

- **Matt zugelassen** (vorher cp, jetzt Matt gegen den Ziehenden): vorher < −999 cp → Ungenauigkeit, vorher < −700 cp → Fehler, sonst Patzer.
- **Matt verloren** (vorher Matt für den Ziehenden, jetzt cp oder Matt gegen ihn): jetzt > 999 cp → Ungenauigkeit, jetzt > 700 cp → Fehler, sonst Patzer (bei Matt gegen ihn zählt cp als 0 → Patzer).
- Längeres, aber weiter erzwungenes Matt (`MateDelayed`) und alle anderen Fälle mit Matt → keine Klassifikation.

`winPercentLoss` im Vertrag ist der Verlust in `winPercent`-Prozentpunkten aus Sicht des Ziehenden, mindestens 0. Er wird immer angegeben, auch wenn ein Matt beteiligt ist (dann mit den ±1000-cp-Werten).

## Zugqualität wie bei Chess.com (Feld `quality`, Issue #60)

Zusätzlich zur Klassifikation oben, die bleibt (Genauigkeit, Profil und Puzzles bauen darauf). Code: `backend/analysis/quality.py`, gleiche Regeln wie im Web (`web/src/analysis/moveQuality.ts`).

| Qualität | Regel (Verlust in Gewinnprozent-Punkten) |
|---|---|
| Buch | Stellung nach dem Zug liegt auf einer benannten Linie der Lichess-Eröffnungsliste (alle Züge davor auch), Verlust < 5; ohne heruntergeladene Liste nie |
| Verpasst | Verlust ≥ 10, der Gegnerzug davor verlor ≥ 10, Ziehender danach noch ≥ 35 % |
| Patzer / Fehler / Ungenauigkeit | ≥ 20 / ≥ 10 / ≥ 5 (Chess.com: Expected Points 0,20 / 0,10 / 0,05) |
| Gut | > 2 |
| Brillant | ≤ 2, Figurenopfer in der eigenen Engine-Linie (nach Antwort und eigenem Folgezug ≥ 2 Bauern weniger), vorher < 90 %, danach ≥ 45 % |
| Großartig | bester Zug, zweitbeste Linie ≥ 15 Punkte schlechter, danach ≥ 45 % |
| Bester / Exzellent | bester Zug (oder Verlust ≤ 0,5) / sonst ≤ 2 |

Quelle der Schwellen: Chess.com-Hilfe „How are moves classified?“ (Expected Points; Chess.com rechnet zusätzlich mit dem Rating, wir nicht). Brillant, Großartig und Verpasst sind eigene Regeln. Gespeicherte Analysen bekommen das Feld beim Abruf nachgerüstet.

## Genauigkeit pro Zug

`AccuracyPercent.fromWinPercents(before, after)`, beide `winPercent` aus Sicht des Ziehenden:

- Wird die Stellung nicht schlechter (`after >= before`): 100.
- Sonst mit `winDiff = before - after`:
  `raw = 103.1668100711649 * exp(-0.04354415386753951 * winDiff) - 3.166924740191411`, Ergebnis `raw + 1`, begrenzt auf 0–100.

## Genauigkeit pro Partie

`AccuracyPercent.gameAccuracy`. Eingabe: die Liste der `winPercent` (Sicht Weiß) aller Stellungen inklusive Startstellung, also `n = Züge + 1` Werte; Matt wie oben als ±1000 cp.

1. Fenstergröße `w = (n - 1) / 10` (ganzzahlig), begrenzt auf 2–8.
2. Fenster: zuerst `min(w, n) - 2` Kopien der ersten `w` Werte, danach alle gleitenden Fenster der Größe `w` (`sliding`). So gibt es genau ein Fenster pro Zug.
3. Gewicht eines Fensters = Standardabweichung der Werte (Populations-Standardabweichung, Division durch die Anzahl), begrenzt auf 0.5–12.
4. Zug `i` (0-basiert) gehört zu Weiß, wenn `i` gerade ist und Weiß angefangen hat (sonst umgekehrt). Genauigkeit des Zuges aus Sicht des Ziehenden wie oben, mit dem Gewicht des Fensters `i`.
5. Pro Farbe: `(gewichtetes Mittel + harmonisches Mittel) / 2`. Im harmonischen Mittel zählt jeder Wert mindestens als 1 (`1 / max(1, v)`).

Sonderfall `sliding` in Scala: Hat die Liste weniger Elemente als die Fenstergröße, liefert `sliding` genau ein (kürzeres) Fenster. Bei sehr kurzen Partien so nachbauen.

## Wendepunkte (eigene Festlegung)

Lichess hat dafür keine feste Regel. Wir nehmen:

1. Kandidaten sind alle klassifizierten Züge (Ungenauigkeit, Fehler, Patzer), sortiert nach `winPercentLoss` absteigend.
2. Davon die bis zu 5 größten.
3. Sind es weniger als 3, wird mit den nächstgrößten Verlusten > 0 bis auf 3 aufgefüllt (Klassifikation dann `none`).
4. Ausgabe nach `ply` sortiert. Eine fehlerfreie Partie kann also weniger als 3 Wendepunkte haben.

## Engine-Einstellungen (eigene Festlegung, Startwerte)

- Partie-Analyse: feste Tiefe 18, MultiPV 2 (wie im Fixture). Feste Knotenzahl ist alternativ möglich und reproduzierbarer über Rechner hinweg; beides ist konfigurierbar.
- Einzelstellung (`/api/evaluate`): schnell statt genau, Startwert Tiefe 12, MultiPV 1.
- Cache-Schlüssel: FEN + Engine-Name/Version + Tiefe/Knoten + MultiPV.
