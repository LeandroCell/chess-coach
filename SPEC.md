# Spec: Chess Coach im Web – V1

Status: **Entwurf, wartet auf Freigabe durch Leandro** (2026-12-24). Justin hat der Richtung laut Leandro zugestimmt.

## 1. Ziel

Freunde öffnen einen Link, melden sich an und nutzen den Chess Coach am PC und am Handy. Niemand installiert etwas, der Stand liegt im Konto, und der Betrieb kostet 0 € im Monat.

**Nutzer:** höchstens etwa 20 eingeladene Leute, dazu Leandro und Justin.

**Was sie tun können:**
- sich mit Google oder mit E-Mail und Passwort anmelden,
- ihren Chess.com-Namen eintragen und ihre Partien importieren,
- Partien analysieren und mit den Regeltexten durchgehen,
- Puzzles, Daily und Liga spielen,
- gegen Bots und den Coach spielen,
- am zweiten Gerät dort weitermachen, wo sie aufgehört haben,
- ihre Daten herunterladen und ihr Konto löschen.

**Was sich damit ändert:** Diese Spec löst zwei Grundsätze ab: „läuft nur lokal, keine Cloud, keine Nutzerverwaltung“ (`CLAUDE.md`, Briefing) und „Backend lokal“ (`docs/decisions.md`). Beide werden mit der Umsetzung angepasst. Weiter gelten: Stockfish liefert die Wahrheit, kein Cheating-Werkzeug, keine Secrets im Repo.

## 2. Aufbau

```text
Browser (PC oder Handy)              Vercel                      Datenbank (Postgres)
  React-Oberfläche        <-------->  FastAPI, kurze Anfragen <->  Konten, Partien,
  Stockfish (WebAssembly)             (vorhandener Python-Code)    Analysen, Fortschritt,
  Bots, Bewertungen                                                Puzzle-Auswahl
```

**Kernidee:** Die teure Rechenarbeit macht das Gerät des Nutzers. Das Backend prüft, wertet aus und speichert, startet aber keine Engine mehr.

| Bereich | Heute | V1 |
|---|---|---|
| Analyse | Backend startet Stockfish, Hintergrundjob | Browser rechnet und schickt Bewertungen je Stellung; Backend baut daraus den Bericht (`analysis/report.py`, Tags, Motive) |
| `/api/evaluate`, `/api/bot/move` | Stockfish/Maia im Backend | Stockfish im Browser |
| Import | ein langer Job | ein Monat pro kurzer Anfrage, Fortschritt im Browser |
| Daten | eine SQLite-Datei, ein Spieler | Postgres, jede persönliche Zeile gehört einem Nutzer |
| Puzzles | 6,2 Mio. lokal | etwa 200.000, über Themen und Wertungen verteilt |
| Liga, Puzzle-Verlauf, Einstellungen | `localStorage` | im Konto; `localStorage` höchstens als Zwischenspeicher |
| KI-Erklärung | optional per Claude | in der Web-Version aus |

### Bausteine und Reihenfolge

| Kürzel | Aufgabe | Braucht |
|---|---|---|
| `spikes` | Machbarkeit klären (Abschnitt 3) | – |
| `accounts` | Anmeldung, Einladungsliste, Nutzer-ID, Postgres, Konto löschen, Datenexport | `spikes` |
| `browser-engine` | Stockfish im Browser, Analyse hochladen, Import in Schritten | `accounts` |
| `training` | Puzzle-Auswahl, Daily, Liga und Einstellungen im Konto, Übernahme des alten Stands | `accounts` |
| `bots` | Bots und Coach mit gedrosseltem Stockfish im Browser | `browser-engine` |
| `launch` | Lizenz, Datenschutzerklärung, Sicherheitsprüfung, Einladungen | alle |

## 3. Zuerst klären: drei Versuche

Vor dem Umbau, jeweils als Wegwerf-Code. Scheitert einer, wird diese Spec angepasst und neu freigegeben.

1. **Tempo am Handy.** Stockfish im Browser analysiert eine Partie mit 40 Zügen (rund 80 Stellungen) auf Leandros Handy in **höchstens 3 Minuten**. Gemessen werden auch erreichte Tiefe, Übereinstimmung der Zugbewertungen mit der heutigen Analyse (Tiefe 18, zwei Varianten) und ob das Gerät drosselt. Sonst: geringere Tiefe am Handy, notfalls Analyse nur am PC.
2. **Anmeldung.** Google und E-Mail/Passwort funktionieren am PC, in Chrome auf Android und in Safari auf dem iPhone, bleiben nach dem Neuladen erhalten, und FastAPI kann den Nutzer sicher prüfen.
   - *Kandidat 1, Neon (Datenbank und Login):* gratis 1 GB Speicher, 100 Rechenstunden und 5 GB Datenverkehr im Monat. Das Token ist im Backend prüfbar (EdDSA, JWKS). Offene Punkte: Safari blockiert Cookies fremder Domains, deshalb muss der Login über unsere eigene Domain laufen; eine Einladungsliste geht nur über einen Webhook; der mitgelieferte Mailversand ist begrenzt und kann keine Bestätigungslinks, nur Codes; eine EU-Region für den Login ist nicht bestätigt.
   - *Kandidat 2, Supabase:* gratis 500 MB, pausiert nach einer Woche ohne Nutzung.
3. **Backend auf Vercel.** FastAPI läuft im Gratis-Tarif unter derselben Domain wie die Oberfläche und in einer EU-Region. Gemessen werden Startzeit und Rechenzeit pro Anfrage.

## 4. Anforderungen

### Konten und Zugang
- Nur eingeladene E-Mail-Adressen bekommen Zugang. Das **Backend** prüft das bei jeder Anfrage, nicht nur die Oberfläche. Leandro kann Adressen hinzufügen und entfernen; eine Verwaltungsseite braucht V1 nicht.
- Bei E-Mail und Passwort muss die Adresse bestätigt sein, bevor sie als eingeladen gilt. Sonst könnte sich jemand mit einer fremden Adresse anmelden.
- Google- und E-Mail-Anmeldung mit derselben bestätigten Adresse führen zum selben Konto.
- „Passwort vergessen“ funktioniert. Passwörter speichert nur der Login-Dienst.
- Jedes Konto hat genau einen Chess.com-Namen und kann ihn ändern. Ob er wirklich dem Nutzer gehört, wird nicht geprüft; Chess.com-Partien sind öffentlich.
- Jeder sieht nur seine eigenen Daten. Fremde IDs beantwortet das Backend mit 404.

### Analyse und Import
- Analysiert wird, solange die Seite offen ist. Nach einer Unterbrechung geht es bei der letzten gespeicherten Stellung weiter.
- Eine fertige Analyse ist auf allen Geräten da und wird nicht erneut gerechnet. Gespeichert wird, mit welcher Tiefe sie entstand.
- Das Backend nimmt nur abgeschlossene, importierte Partien an und prüft Form, Größe und Regelkonformität der gelieferten Züge. Die Bewertungen selbst muss es dem Browser glauben; ein Schwindler verfälscht damit nur sein eigenes Profil.
- Beim Import bleiben die Regeln für die Chess.com-API bestehen (nacheinander, bei Überlast warten, abgeschlossene Monate nicht erneut laden).

### Training und Bots
- Puzzle-Rating, Versuche, Wiederholungen, Liga und Einstellungen gehören zum Konto.
- Beim ersten Login wird der Stand aus dem Browser einmalig angeboten und übernommen. Automatisch klappt das nur, wenn die Webadresse gleich bleibt.
- Die 33 vorhandenen Partien werden neu von Chess.com geholt.
- Alle Bots spielen mit gedrosseltem Stockfish. Schwache Stufen dürfen weniger menschlich wirken als mit Maia.

### Datenschutz und Recht
- Gespeichert werden nur: E-Mail, Name aus dem Login, Chess.com-Name, Partien, Analysen, Fortschritt, Einstellungen. Kein Tracking, keine Werbung.
- „Daten herunterladen“ liefert alle eigenen Daten als JSON. „Konto löschen“ entfernt sie samt Login-Konto.
- Datenbank und Backend stehen in der EU. Datenschutzerklärung mit Kontaktadresse, erreichbar ohne Anmeldung; Dienstleister (Vercel, Datenbank, Google) werden genannt.
- Der Code kommt unter GPL-3.0, weil Stockfish und chessground an die Nutzer ausgeliefert werden. Die Seite verlinkt Lizenz und Quellcode. Beide Autoren müssen zustimmen.
- Die Vercel-Sperre („Deployment Protection“) fällt für die Produktions-Domain erst weg, wenn Lizenz, Datenschutzerklärung und Zugangsprüfung fertig sind.

## 5. Technik und Befehle

Bestehender Stack bleibt: Python 3.12+, FastAPI, SQLAlchemy, Alembic, `python-chess`; React, Vite, TypeScript, chessground, `chess.js`. Neu: Postgres, ein Login-Dienst, Stockfish als WebAssembly (`stockfish` von nmrugg, GPL-3.0), Playwright für Browser-Tests. Versionen legt der Plan fest.

```bash
# backend/
uv run pytest
uv run ruff check . && uv run ruff format --check .
uv run alembic upgrade head
uv run uvicorn api.main:app --reload
# web/
pnpm test --run
pnpm lint && pnpm build
pnpm dev
```

Ein gemeinsamer Befehl für alle Prüfungen und der Playwright-Befehl kommen mit dem Gerüst dazu.

**Struktur:** `backend/`, `web/`, `contracts/` bleiben. Neu sind voraussichtlich `backend/accounts/` (Anmeldung, Einladungen, Export, Löschen), `web/src/engine/` (Stockfish im Worker), `web/e2e/` (Playwright) und `tasks/` (Plan und Aufgaben).

**Stil:** wie bisher, Code auf Englisch. Der Nutzer kommt immer aus der geprüften Anmeldung, nie aus einem Parameter:

```python
@router.get("/api/games/{gameId}")
def get_game(session: SessionDep, user: CurrentUser, game_id: GameId) -> GameDetail:
    game = session.scalar(select(Game).where(Game.id == game_id, Game.user_id == user.id))
    if game is None:
        raise HTTPException(404, "Game not found")
    return to_detail(game)
```

## 6. Tests

- **Backend (`pytest`):** bestehende Tests bleiben grün, zusätzlich gegen Postgres, weil es sich anders verhält als SQLite. Für **jeden** Endpunkt mit persönlichen Daten: ohne Anmeldung 401, nicht eingeladen 403, fremde Daten 404.
- **Web (`vitest`):** Ansteuerung der Browser-Engine mit einer Attrappe, Fortsetzen nach Unterbrechung.
- **Browser (Playwright):** anmelden, importieren, analysieren, Puzzle lösen, Gerät wechseln, Konto löschen; in Desktop- und Handygröße.
- **Vertrag:** `contracts/openapi.json` zuerst, Backend und Web dagegen geprüft.
- **Von Hand:** echtes Android-Gerät und echtes iPhone, weil Tests Safari und Hitze nicht zeigen.
- Unabhängige Prüfung durch `pruefer` am Ende jeder Phase, bei Login und Rechten sofort.

## 7. Grenzen

- **Immer:** kleine PRs mit grüner CI; Vertrag zuerst; Nutzerprüfung im Backend; die heutige lokale Version bleibt bis zur Umstellung benutzbar.
- **Vorher fragen:** neue Dienste oder Konten anlegen, alles, was Geld kosten kann, neue Abhängigkeiten, Lizenz setzen, Sperre aufheben, Freunde einladen, lokale Daten löschen.
- **Nie:** Zahlungsdaten hinterlegen, Secrets oder echte Nutzerdaten ins Repo, laufende Chess.com-Partien auslesen, Tests abschwächen.

**Zusammenarbeit:** Für dieses Vorhaben darf Leandros Claude auch in `web/` arbeiten; Justin schaut die PRs durch. Phase 7 (Puzzle-Pfad, Wochenbericht) pausiert bis nach dem Start.

## 8. Fertig, wenn

1. Ein eingeladener Freund meldet sich an einem fremden Gerät an, importiert und analysiert seine erste Partie, ohne Hilfe und ohne Installation.
2. Eine am PC analysierte Partie und der Liga-Stand erscheinen am Handy im selben Konto.
3. Die Analyse einer 40-Züge-Partie hält das Ziel aus Abschnitt 3 ein (oder den danach freigegebenen Ersatz).
4. Nicht eingeladene Personen kommen an keine Daten; der Test mit zwei Konten zeigt keine Vermischung.
5. Export enthält alle eigenen Daten; nach dem Löschen findet sich in der Datenbank nichts mehr davon.
6. Zwei Wochen Betrieb mit mindestens drei Leuten bleiben im Gratis-Tarif, hochgerechnet auf 20 Leute mit Reserve.
7. Die Tests aus Abschnitt 6 sind grün, die Prüfung durch `pruefer` hat keine offenen schweren Befunde.

Danach entfällt die lokale Version für Endnutzer; zum Entwickeln läuft weiter alles auf dem eigenen Rechner.

## 9. Nicht in V1

- **Maia im Browser:** braucht einen Umbau des Netzes; schwache Bots gehen vorerst ohne.
- **Rangliste und Freunde:** erst Einzelkonten, später nur mit Zustimmung.
- **KI-Erklärungen:** würden Leandro pro Nutzung Geld kosten.
- **Eigene Rust-Engine als Gegner:** seit #138 ohnehin nicht wählbar; ließe sich später zu WebAssembly bauen.
- **Offline-Betrieb und App-Store-App:** die Webseite genügt.
- **Offene Registrierung:** mehr Missbrauch, Support und Datenschutz.
- **Puzzle-Pfad und Wochenbericht:** Phase 7, danach auf der neuen Grundlage.

## 10. Risiken und offene Punkte

| Risiko | Umgang |
|---|---|
| Handy zu langsam oder zu heiß | Versuch 1 vor allem anderen |
| Gratis-Tarif erreicht oder geändert: Vercel 4 Stunden Rechenzeit im Monat, danach laut Doku meist bis zu 30 Tage Sperre der Funktion | Verbrauch messen, keine Rechenarbeit im Backend, Standard-Postgres für einen möglichen Umzug, regelmäßige Sicherung |
| Vercels Gratis-Tarif ist nur für private, nicht kommerzielle Nutzung | keine Einnahmen, keine Werbung |
| Chess.com bremst Anfragen von Vercel | Alternative: Der Browser holt die Partien selbst, die Chess.com-API erlaubt das (geprüft 2026-12-24) |
| Impressum und Datenschutzerklärung: Quellen sind für private Seiten uneinig | Datenschutzerklärung mit Kontakt immer; Rest vor dem Start prüfen, keine Rechtsberatung |

Vor dem Start zu entscheiden, nicht jetzt: welche Kontaktadresse öffentlich steht und ob Justin der GPL-3.0 ausdrücklich zustimmt.

Stand der Tarifangaben: Doku von Neon und Vercel, 2026-12-24; Supabase laut Preisseite aus der Websuche.
