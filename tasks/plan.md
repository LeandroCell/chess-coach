# Bauplan: Chess Coach im Web – V1

Grundlage: [`SPEC.md`](../SPEC.md) (freigegeben 2026-12-24). Aufgaben zum Abhaken: [`todo.md`](todo.md).
Status: **Entwurf, wartet auf Freigabe durch Leandro.**

## 1. Überblick

Der vorhandene Python-Code bleibt das Herz: Er wertet Partien aus, baut das Profil und wählt Puzzles. Drei Dinge ändern sich: Alles Persönliche gehört einem Konto, Stockfish rechnet im Browser, und das Backend beantwortet nur noch kurze Anfragen.

```text
Phase 0  Drei Versuche        geht es überhaupt?
Phase 1  Durchstich           anmelden und den eigenen Namen sehen, online
Phase 2  Konten und Partien   Import, Trennung der Nutzer, Export, Löschen
Phase 3  Analyse im Browser
Phase 4  Training im Konto    Puzzles, Daily, Liga, Einstellungen
Phase 5  Bots und Handy
Phase 6  Start
```

Phase 4 hängt nur an Phase 2, nicht an Phase 3. Gebaut wird trotzdem nacheinander, weil beide dieselben Dateien anfassen.

## 2. Gemessen am 2026-12-24

Lokale Datenbank, 27 vollständig zwischengespeicherte Partien, Leandros Laptop. Vercel-Rechner sind vermutlich anders schnell; Versuch 0.3 misst dort nach.

| Was | Wert | Folge |
|---|---|---|
| Bericht aus fertigen Bewertungen bauen | 167 ms pro Partie | 10.000 Partien ≈ 28 Minuten Rechenzeit, passt in 4 Stunden im Monat |
| PGN einlesen | 5 ms pro Partie | Import ist günstig |
| Eröffnungsliste laden | 2,9 s bei **jedem** Kaltstart | muss vorberechnet werden (Aufgabe 1.2) |
| Analyse als JSON | 53 KB, komprimiert 15 KB | Speicher reicht, Postgres komprimiert selbst |
| Puzzle-Zeile | rund 170 Zeichen, 5 Themen | 200.000 Puzzles brauchen mit Themen-Index eher 100 bis 200 MB als 50 MB (Korrektur zur ersten Schätzung); wird in 4.1 gemessen |

## 3. Architektur

### 3.1 Entscheidungen

| # | Entscheidung | Grund | Verworfen |
|---|---|---|---|
| A1 | Gemeinsamer Zweig `web-v1`; Aufgaben kommen als kleine PRs dorthin, am Ende ein PR nach `main` | `main` liefert die heutige Seite an Vercel aus und passt zum lokalen Backend. Halbe Umbauten dort würden die laufende Version zerstören | Beide Betriebsarten im selben Code: doppelte Arbeit und doppelte Tests |
| A2 | Eigenes zweites Vercel-Projekt zum Ausprobieren | Die heutige Seite bleibt unberührt. Beim Start wird das **alte** Projekt umgestellt, damit die Adresse und der Liga-Stand im Browser erhalten bleiben | Neue Adresse: automatische Übernahme des Stands ginge verloren |
| A3 | Alle persönlichen Tabellen bekommen `user_id` als Teil des Schlüssels; Partien werden pro Nutzer gespeichert, auch wenn zwei Freunde gegeneinander gespielt haben | Trennung und Löschen sind einfach und sicher | Geteilte Partien: spart kaum Platz, macht jede Abfrage und das Löschen heikel |
| A4 | Neue Migrationskette nur für die Web-Version, beginnend mit einem frischen Schema | Die alten zwölf nutzen SQLite-Eigenheiten (`NOCASE`). Alte Partien werden laut Spec neu importiert | Alte Kette umbauen |
| A5 | Der Browser sammelt die Bewertungen einer Partie in IndexedDB und lädt sie **einmal** fertig hoch | Eine Anfrage statt 80. Nach dem Schließen geht es auf demselben Gerät weiter | Jede Stellung einzeln speichern: weckt ständig Datenbank und Backend |
| A6 | Import in Schritten: Der Browser fordert Monat für Monat an | Kein Hintergrundjob nötig, Fortschritt ist sichtbar, jeder Schritt darf wiederholt werden | Ein langer Job: überlebt auf Vercel nicht verlässlich |
| A7 | Liga, Puzzle-Protokoll und Einstellungen als je ein JSON-Dokument mit Versionsnummer | Die Regeln leben schon getestet im Web; das Backend muss sie nicht kennen | Eigene Tabellen: viel Arbeit ohne Nutzen für V1 |
| A8 | Theorie-Fortsetzungen der Eröffnungen werden auf Leandros PC vorberechnet und mitgeliefert | Alle teilen sie. Kämen sie aus Browsern, könnte ein Nutzer sie für alle verfälschen | Im Backend rechnen |
| A9 | Migrationen laufen als bewusster Schritt vor dem Veröffentlichen | Beim Start einer Funktion würden mehrere gleichzeitig migrieren | Beim Start wie heute |
| A10 | Login-Dienst wird nach Versuch 0.2 gewählt | Offene Fragen lassen sich nur ausprobieren | Jetzt festlegen |

### 3.2 Bausteine

| Baustein | Schnittstelle | Dahinter verborgen |
|---|---|---|
| `backend/accounts/` | `CurrentUser` als FastAPI-Abhängigkeit | Token prüfen, bestätigte E-Mail, Einladung, Konto anlegen |
| `backend/analysis/submission.py` | `build_from_submission(game, submission) → Bericht` oder Fehler | Prüfung der Browser-Daten, danach vorhandenes `build_report` |
| `web/src/engine/` | `evaluate(fen, einstellungen)`, `play(fen, elo)`, `stop()` | Worker, UCI, Warteschlange, Abbruch, Neustart nach Absturz |
| `web/src/account/` | `useAccount()`; Token hängt automatisch an jeder Anfrage | Login-Dienst, Erneuern, Abmelden |
| `web/src/account/syncedState.ts` | `load(key)`, `save(key, wert)` | lokaler Zwischenspeicher, Version, Konfliktlösung |

Für die Anmeldung gibt es zwei Umsetzungen: den echten Dienst und eine Testanmeldung für automatische Tests. Die Testanmeldung verweigert den Start, sobald das Backend auf Vercel läuft.

### 3.3 Vertrag (`contracts/openapi.json`)

Jede Änderung zuerst als eigener kleiner PR. Fehler behalten die heutige Form `{detail}`.

| Endpunkt | Zweck |
|---|---|
| `GET /api/me`, `PATCH /api/me` | eigenes Konto; Chess.com-Name und Zeitzone ändern |
| `DELETE /api/me`, `GET /api/me/export` | Konto löschen, Daten herunterladen |
| `POST /api/imports`, `POST /api/imports/{importId}/steps` | Import anlegen, nächsten Monat holen; ein doppelter Aufruf schadet nicht |
| `PUT /api/games/{gameId}/analysis` | Bewertungen hochladen, Antwort ist der Bericht. Wiederholbar; ersetzt nur eine flachere Analyse |
| `GET`, `PUT /api/me/state/{key}` | Liga, Protokoll, Einstellungen; veraltete Version ergibt 409 |
| `GET /api/daily` | „heute“ gilt in der Zeitzone des Nutzers statt der des Rechners |

Entfallen: `POST …/analysis`, `…/analysis/status`, `/api/evaluate`, `/api/bot/*`, `…/explanation*`. `username` als Parameter entfällt ebenfalls, der Name kommt aus dem Konto.

401 heißt nicht angemeldet, 403 nicht eingeladen oder E-Mail unbestätigt, 404 gibt es nicht **oder gehört jemand anderem**.

## 4. Bedrohungen

Schützenswert: E-Mail-Adressen, die Trennung der Konten, das Gratis-Kontingent, Zugangsdaten der Dienste.

| Angriff | Schutz | Nachweis |
|---|---|---|
| Fremde Partie über ihre ID öffnen | `user_id` im Schlüssel und in jeder Abfrage, 404 | Test, der **jeden** Endpunkt aus dem Vertrag mit zwei Konten durchgeht; ein neuer Endpunkt ohne Eintrag lässt ihn scheitern |
| Gefälschtes oder abgelaufenes Token | Signatur, Aussteller, Empfänger, Ablauf und fest vorgegebenes Verfahren prüfen | ein Test je Fall |
| Mit fremder, unbestätigter E-Mail anmelden | nur bestätigte Adressen gelten als eingeladen | Test, dazu Versuch 0.2 |
| Einladung entzogen, Token noch gültig | Einladung wird bei jeder Anfrage geprüft | Test |
| Kaputte oder riesige Analyse hochladen | Anzahl der Stellungen muss zur Partie passen, jeder Zug legal, feste Obergrenzen, sonst 422 | Tests mit absichtlich falschen Daten |
| Chess.com-Name als Weg zu anderen Adressen | erlaubte Zeichen und Länge, fester Zielserver | Test |
| Kontingent leerziehen | Anfragen ohne Token enden vor der Datenbank, Grenzen pro Nutzer, Verbrauch beobachten | Lastprobe in Phase 6. Ob Vercels Gratis-Firewall hilft, ist zu prüfen |
| Eingeschleustes Skript auf der Seite | strenge Content-Security-Policy, Login-Cookie für Skripte unlesbar, falls der Dienst es erlaubt | Prüfung der Kopfzeilen im Browser-Test |
| Zugangsdaten im öffentlichen Repo | nur in Vercel und `.env`; Suche danach in der CI | CI-Schritt |
| E-Mail-Adressen in Protokollen | nur interne Nutzer-ID protokollieren | Durchsicht in jeder Phase |

**Datenschutz-Fund:** Die Sprachausgabe lädt ihre Stimmen von Hugging Face. Dabei erfährt ein Server außerhalb unserer Kontrolle die IP-Adresse der Freunde. Plan: Stimmen erst nach bewusstem Einschalten laden und in der Datenschutzerklärung nennen; selbst ausliefern nur, wenn Größe und Stimmen-Lizenz passen. Entscheidung in 6.2.

## 5. Teststrategie

- Ein Befehl für alles: `scripts/check.sh` (Lint, Typen, Tests, Vertrag, Build).
- Backend-Tests lokal gegen SQLite, in der CI zusätzlich gegen echtes Postgres. Auf Leandros Laptop gibt es weder Docker noch Postgres; Fehler, die nur Postgres zeigt, fallen dort erst in der CI auf.
- Die neue Zugwahl der Bots und die Kurzbewertung werden gegen Beispielwerte aus dem heutigen Python-Code geprüft, damit sich das Verhalten nicht unbemerkt ändert.
- Playwright läuft gegen das echte Backend mit Testanmeldung, in Desktop- und Handygröße. Chess.com und Stockfish sind dabei Attrappen, ein kurzer Test nutzt das echte Stockfish.
- Echte Anmeldung, Safari auf dem iPhone und Hitze am Handy prüfen Menschen. Dafür brauchen wir ein iPhone.

## 6. Gestaltung

Der heutige Look bleibt: neutrales Grau, Geist als Schrift, eine Akzentfarbe, Farbe nur auf dem Brett und in der Liga. Neu sind Anmeldung, Konto, Zustände während der Analyse und die Handy-Ansicht.

- **Produkt:** Zeigt Freizeitspielern an ihren eigenen Chess.com-Partien, was sie üben sollten.
- **Charakter:** ruhig, genau, ein wenig verspielt.
- **Welt:** Holzbrett, Turniertisch, Partieformular. Daher der vorhandene Holzton als Akzent.
- **Besondere Momente:** das Brett selbst und die Liga. Auf der Anmeldeseite steht ein echtes Brett mit einer Stellung aus den CC0-Puzzles, sonst nichts Dekoratives.
- **Wiedererkennung:** der Springer aus dem Schriftzug; beim Analysieren rückt er mit dem Fortschritt vor.

Bedienung:
- Am Handy fünf Reiter unten: Heute, Partien, Brett, Puzzles, Liga. Errungenschaften und Einstellungen liegen hinter dem Konto-Knopf oben. Am PC bleibt die obere Leiste.
- Das Brett nutzt die volle Handybreite, wichtige Knöpfe liegen darunter in Daumennähe. Die Seite scrollt nicht, während man eine Figur zieht.
- Tippflächen mindestens 44 × 44 px, Text mindestens 11 px und in Eingabefeldern 16 px (sonst zoomt das iPhone), Kontrast 4,5:1.
- Farbe trägt nie allein eine Bedeutung. Tastatur, Screenreader und „weniger Bewegung“ funktionieren.
- Die Analyse zeigt echten Fortschritt, lässt sich anhalten und sagt, dass die Seite offen bleiben muss.
- Fehlertexte nennen Ursache und nächsten Schritt. „Konto löschen“ fragt nach und bietet vorher den Download an.

## 7. Risiken

| Risiko | Folge | Umgang |
|---|---|---|
| Handy schafft das Ziel nicht | Konzept ändert sich | Versuch 0.1 zuerst |
| Anmeldung scheitert auf dem iPhone | anderer Dienst | Versuch 0.2 mit zwei Kandidaten |
| `web-v1` und `main` laufen auseinander | mühsames Zusammenführen | `main` mindestens wöchentlich übernehmen, Justin kündigt große Umbauten an |
| Datenbanktreiber oder Token-Bibliothek auf Leandros Laptop gesperrt | lokal nicht testbar | in 0.2 und 0.3 prüfen; reine Python-Alternative oder Test in der CI |
| Gratis-Grenzen ändern sich | Umzug nötig | Standard-Postgres, monatliche Sicherung; Sicherungen höchstens 30 Tage behalten, damit Löschen wirkt |
| Bots fühlen sich ohne Maia anders an | weniger Spaß | bestehende Regel für schwache Stufen übernehmen, Maia steht für später bereit |

## 8. Was Leandro tun muss

| Wann | Was |
|---|---|
| 0.1 | Testseite auf dem Handy öffnen, Ergebnis schicken |
| 0.2 | Konten beim Login-Dienst und in der Google-Konsole anlegen, Zugangsdaten selbst eintragen; jemanden mit iPhone finden |
| 0.3 | zweites Vercel-Projekt erlauben |
| 6.1 | Lizenz bestätigen, auch Justin schriftlich auf GitHub |
| 6.2 | Kontaktadresse für die Datenschutzerklärung nennen |
| 6.5 | Umstellung freigeben, Einladungen eintragen |
