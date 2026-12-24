# Aufgaben: Chess Coach im Web – V1

Plan und Begründungen: [`plan.md`](plan.md). Größe: S = 1–2 Dateien, M = 3–5. Jede Aufgabe ist ein PR in den Zweig `web-v1`, außer den Versuchen.

**Für jede Aufgabe gilt zusätzlich:** Test zuerst, alle Prüfungen grün (`scripts/check.sh` ab 1.1), selbst durchgesehen, hier abgehakt, committet.

## Stand

- Plan freigegeben am 2026-12-24. Nächste Aufgabe: 0.1 (Tempo am Handy).
- Zweig: `web-v1`, enthält Spec, Plan und Aufgaben. Versuche in eigenen Zweigen davon abzweigen.
- Gemerkt: Der Login-Dienst wird erst nach 0.2 gewählt. Konten, Vercel-Projekt und Hochladen nur mit Leandros Zustimmung.
- Offen: keine Entscheidung nötig vor 0.1. Für 0.1 öffnet Leandro eine Testseite auf seinem Handy.

## Phase 0 – Drei Versuche (Wegwerf-Code, kommt nicht in die App)

- [ ] **0.1 Tempo am Handy** (S, braucht: –)
  - Fertig, wenn: Zeit, Tiefe und Verlauf für eine Partie mit 40 Zügen auf Leandros Handy vorliegen, bei mindestens drei Tiefen; Übereinstimmung der Zugbewertungen mit der heutigen Analyse ist berechnet; Analysetiefe für Handy und PC ist festgelegt.
  - Prüfen: Testseite auf dem echten Handy, zweimal hintereinander wegen Erwärmung. Ziel: höchstens 3 Minuten.
  - Dateien: Versuchsordner außerhalb der App, Ergebnis in `docs/analysis-notes.md`
- [ ] **0.2 Anmeldung** (M, braucht: Konten von Leandro)
  - Fertig, wenn: Google und E-Mail/Passwort am PC, auf Android und in Safari auf dem iPhone klappen und Neuladen überstehen; Backend prüft das Token samt bestätigter E-Mail; Löschen eines Login-Kontos per Programm geht; EU-Region ist belegt.
  - Prüfen: von Hand auf drei Geräten, falsches Token wird abgelehnt.
  - Ergebnis: Dienst gewählt, Eintrag in `docs/decisions.md`
- [ ] **0.3 Backend auf Vercel** (S, braucht: Erlaubnis für zweites Projekt)
  - Fertig, wenn: `/api/health` und die Oberfläche unter einer Adresse laufen, in einer EU-Region, mit Datenbankzugriff; Kaltstart und Rechenzeit eines Berichts sind gemessen.
  - Prüfen: Messwerte aus dem Vercel-Protokoll, Hochrechnung auf 20 Nutzer.

**Kontrollpunkt 0:** Ergebnisse mit Leandro besprechen. Weicht etwas von der Spec ab, erst `SPEC.md` ändern. Danach neue Sitzung.

## Phase 1 – Durchstich

- [ ] **1.1 Prüfbefehl und Postgres in der CI** (M, braucht: 0.x)
  - Fertig, wenn: `scripts/check.sh` alle Prüfungen ausführt; Backend-Tests in der CI gegen SQLite und Postgres laufen; die CI nach Zugangsdaten sucht.
  - Dateien: `scripts/check.sh`, `.github/workflows/backend.yml`, `backend/tests/conftest.py`
- [ ] **1.2 Backend startet serverlos** (M, braucht: 1.1)
  - Fertig, wenn: der Start keine Migration, keinen Hintergrundjob und keine Engine auslöst; die Eröffnungsliste vorberechnet ist und in höchstens 0,3 s lädt; das Testprojekt auf Vercel ausliefert.
  - Dateien: `backend/api/main.py`, `backend/openings/book.py`, `scripts/build-openings`, Vercel-Konfiguration
- [ ] **1.3 Vertrag und Konto im Backend** (M, braucht: 0.2, 1.2)
  - Fertig, wenn: `GET /api/me` das Konto liefert; 401 und 403 wie im Plan; Einladungen per Befehl hinzugefügt und entzogen werden; die Testanmeldung auf Vercel nicht startet.
  - Prüfen: ein Test je Angriff aus Plan Abschnitt 4 (Token, unbestätigt, entzogen). **`pruefer` sofort, mit `security-and-hardening`.**
  - Dateien: `contracts/openapi.json`, `backend/accounts/`, `backend/db/models.py`, Migration
- [ ] **1.4 Anmelden in der Oberfläche** (M, braucht: 1.3)
  - Fertig, wenn: Anmelden, Registrieren, Passwort vergessen und Abmelden gehen; „nicht eingeladen“ verständlich erklärt wird; ohne Anmeldung keine App-Seite erscheint.
  - Dateien: `web/src/account/`, `web/src/api/client.ts`, `web/src/App.tsx`
- [ ] **1.5 Playwright** (S, braucht: 1.4)
  - Fertig, wenn: anmelden, eigenen Namen sehen, neu laden, abmelden automatisch in Desktop- und Handygröße in der CI läuft.
  - Dateien: `web/e2e/`, `web/playwright.config.ts`, `.github/workflows/web.yml`

**Kontrollpunkt 1:** Leandro meldet sich online auf dem Testprojekt an, am PC und am Handy. Review durch `pruefer`. Neue Sitzung.

## Phase 2 – Konten und Partien

- [ ] **2.1 Partien gehören einem Nutzer** (M, braucht: 1.3)
  - Fertig, wenn: Partien, Züge, Importe und Analysen `user_id` tragen; Liste und Einzelansicht nur Eigenes zeigen; zwei Nutzer dieselbe Partie haben können.
  - Dateien: `backend/db/models.py`, Migration, `backend/importer/store.py`, `backend/api/games.py`
- [ ] **2.2 Puzzles, Rating und Profil gehören einem Nutzer** (M, braucht: 2.1)
  - Fertig, wenn: Rating, Versuche, Verlauf, Wiederholungen und eigene Puzzles getrennt sind; das Profil den Namen aus dem Konto nimmt; Groß-/Kleinschreibung auf Postgres funktioniert.
  - Dateien: `backend/puzzles/{service,own,review}.py`, `backend/player_profile/service.py`, `backend/api/puzzles.py`
- [ ] **2.3 Wächter-Test für die Trennung** (S, braucht: 2.2)
  - Fertig, wenn: ein Test alle Endpunkte des Vertrags ohne Anmeldung, uneingeladen und als fremder Nutzer aufruft und bei einem unbekannten Endpunkt scheitert. **`pruefer` sofort.**
  - Dateien: `backend/tests/test_isolation.py`
- [ ] **2.4 Import in Schritten** (M, braucht: 2.1)
  - Fertig, wenn: der erste Login nach dem Chess.com-Namen fragt; Monate einzeln mit Fortschritt geladen werden; Abbruch, Wiederholung und Überlast bei Chess.com nichts verdoppeln.
  - Dateien: Vertrag, `backend/importer/jobs.py`, `backend/api/imports.py`, `web/src/games/useAutoImport.ts`, Konto-Seite
- [ ] **2.5 Herunterladen und Löschen** (M, braucht: 2.2)
  - Fertig, wenn: der Export jede persönliche Tabelle enthält; Löschen alle Zeilen und das Login-Konto entfernt und nach einem Teilfehler wiederholbar ist; ein Test neue Tabellen mit `user_id` automatisch einschließt. **`pruefer` sofort.**
  - Dateien: `backend/accounts/`, `backend/api/me.py`, `web/src/account/`

**Kontrollpunkt 2:** Leandro und Justin importieren getrennt; keiner sieht Daten des anderen. Neue Sitzung.

## Phase 3 – Analyse im Browser

- [ ] **3.1 Stockfish-Baustein** (M, braucht: 0.1)
  - Fertig, wenn: `evaluate`, `play` und `stop` mit Attrappe und mit echtem Stockfish getestet sind; die Oberfläche beim Rechnen flüssig bleibt; ein Absturz sich erholt.
  - Dateien: `web/src/engine/`
- [ ] **3.2 Analyse annehmen** (M, braucht: 2.1)
  - Fertig, wenn: `PUT …/analysis` aus gültigen Daten denselben Bericht baut wie heute; falsche Anzahl, illegale Züge und Übergröße 422 geben; eigene Puzzles dabei entstehen.
  - Prüfen: Vergleich mit gespeicherten Bewertungen einer Beispielpartie.
  - Dateien: Vertrag, `backend/analysis/submission.py`, `backend/api/analysis.py`, `backend/puzzles/own.py`
- [ ] **3.3 Partie analysieren und fortsetzen** (M, braucht: 3.1, 3.2)
  - Fertig, wenn: eine geöffnete Partie im Browser analysiert wird; Fortschritt und Anhalten sichtbar sind; Neuladen an derselben Stelle weitermacht; am zweiten Gerät nichts neu gerechnet wird.
  - Dateien: `web/src/analysis/useAnalysis.ts`, `web/src/engine/draft.ts`, Analyse-Ansicht
- [ ] **3.4 Einzelstellungen im Browser** (S, braucht: 3.1)
  - Fertig, wenn: freies Brett, Coach und „Nochmal versuchen“ ohne `/api/evaluate` laufen und die Werte zur heutigen Antwortform passen.
  - Dateien: `web/src/analysis/evaluate.ts`
- [ ] **3.5 Warteschlange und Eröffnungstheorie** (M, braucht: 3.3)
  - Fertig, wenn: unanalysierte Partien nacheinander bei offener Seite laufen, am Handy nur nach Antippen; nie zwei Tabs dieselbe Partie rechnen; vorberechnete Theorie angezeigt wird.
  - Dateien: `web/src/engine/queue.ts`, `backend/openings/theory.py`, Skript

**Kontrollpunkt 3:** eine Partie am PC analysieren, am Handy ansehen, dazu eine komplett am Handy. Neue Sitzung.

## Phase 4 – Training im Konto

- [ ] **4.1 Puzzle-Auswahl** (M, braucht: 2.2)
  - Fertig, wenn: ein Skript rund 200.000 Puzzles wiederholbar gleich auswählt; jedes Thema und jeder 100er-Bereich, in dem es genug gibt, abgedeckt ist; Tabelle samt Index höchstens 200 MB braucht; die nächste Aufgabe in unter 100 ms gefunden wird.
  - Dateien: `backend/puzzles/{select,lichess,service}.py`, Test
- [ ] **4.2 Daily in der eigenen Zeitzone** (S, braucht: 2.2)
  - Fertig, wenn: „heute“ um Mitternacht des Nutzers wechselt, auch bei der Zeitumstellung.
  - Dateien: `backend/player_profile/daily.py`, `backend/api/daily.py`
- [ ] **4.3 Stand im Konto speichern** (M, braucht: 1.3)
  - Fertig, wenn: nur die drei bekannten Dokumente mit Größengrenze angenommen werden; gleichzeitiges Speichern 409 gibt statt still zu überschreiben.
  - Dateien: Vertrag, `backend/accounts/state.py`, `backend/api/me.py`, Migration
- [ ] **4.4 Liga, Protokoll, Einstellungen umstellen** (M, braucht: 4.3)
  - Fertig, wenn: alles am zweiten Gerät erscheint; ein Konflikt keinen Fortschritt verliert; nach dem Abmelden nichts vom vorigen Nutzer sichtbar bleibt.
  - Dateien: `web/src/account/syncedState.ts`, `web/src/league/progress.ts`, `web/src/puzzles/puzzleLog.ts`, `web/src/settings/SettingsProvider.tsx`
- [ ] **4.5 Alten Stand übernehmen** (S, braucht: 4.4)
  - Fertig, wenn: der erste Login den Browser-Stand einmal anbietet; Ablehnen und Annehmen nur einmal gefragt werden; ein vorhandener Konto-Stand nie überschrieben wird.

**Kontrollpunkt 4:** Liga am PC spielen, am Handy weiterspielen. Neue Sitzung.

## Phase 5 – Bots und Handy

- [ ] **5.1 Bot-Züge im Browser** (M, braucht: 3.1)
  - Fertig, wenn: alle 31 Bots und der Coach ohne Backend ziehen; die Zugwahl bei gleichen Eingaben der heutigen Python-Regel entspricht; Maia nirgends mehr angeboten wird.
  - Dateien: `web/src/engine/botMove.ts`, `web/src/coach/botMove.ts`
- [ ] **5.2 Engines aus dem Backend entfernen** (M, braucht: 3.4, 5.1)
  - Fertig, wenn: Engine-, Bot- und Erklär-Endpunkte samt Oberfläche aus dem Vertrag und Code verschwunden sind; `engine/` und das Match-Werkzeug weiter laufen.
- [ ] **5.3 Navigation und Brett am Handy** (M, braucht: 1.4)
  - Fertig, wenn: fünf Reiter unten stehen; das Brett bei 360 px Breite ganz passt; Ziehen und Tippen ohne Scrollen gehen.
- [ ] **5.4 Übrige Seiten am Handy** (M, braucht: 5.3)
  - Fertig, wenn: Heute, Partien, Analyse, Liga, Errungenschaften und Einstellungen bei 360 px ohne seitliches Scrollen laufen; Tippflächen und Kontrast wie im Plan sind.
  - Prüfen: erst `unslop`, dann `apple-design`, echte Geräte.

**Kontrollpunkt 5:** ein Abend normale Nutzung nur am Handy. Neue Sitzung.

## Phase 6 – Start

- [ ] **6.1 Lizenz** (S, braucht: Ja von beiden) – GPL-3.0 im Repo, Lizenz- und Quellcode-Link auf der Seite, Lizenzen der Bibliotheken, Schriften, Klänge und Stimmen geprüft.
- [ ] **6.2 Datenschutz** (M, braucht: Kontaktadresse) – Erklärung ohne Anmeldung erreichbar, Dienstleister und Verträge genannt, Sprachausgabe geklärt, Impressumsfrage recherchiert und Leandro vorgelegt.
- [ ] **6.3 Absichern und beobachten** (M, braucht: 5.2) – Sicherheits-Kopfzeilen, Grenzen pro Nutzer, Fehlerprotokoll ohne persönliche Daten, Verbrauchsübersicht, Sicherung und **geprobte** Wiederherstellung. **`pruefer` mit `security-and-hardening`.**
- [ ] **6.4 Probelauf** (S, braucht: 6.1–6.3) – zwei Wochen mit mindestens drei Leuten, alle Punkte aus Spec Abschnitt 8 belegt, Verbrauch auf 20 Leute hochgerechnet.
- [ ] **6.5 Umstellung** (M, braucht: 6.4 und Freigabe) – PR `web-v1` nach `main`, altes Vercel-Projekt umstellen, Rückweg vorher geprobt, Einladungen, `README.md`, `CLAUDE.md` und `docs/` aktualisiert, lokaler Autostart erst danach entfernt.

**Kontrollpunkt 6:** Abnahme gegen `SPEC.md`. Danach geht Phase 7 (Puzzle-Pfad) auf der neuen Grundlage weiter.
