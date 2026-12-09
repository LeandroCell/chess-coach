# Git-Workflow im Detail

## Branches

- `main` ist geschützt, es gibt keine direkten Pushes.
- Präfixe: `a/` (Backend, Leandro), `b/` (Web, Justin), `e/` (Engine), `docs/` (gemeinsame Doku).
- Eine Aufgabe pro Branch, kleine PRs.

## Worktrees: eine Claude-Session = ein Ordner

```bash
# aus dem Haupt-Klon heraus, neuer Branch in eigenem Ordner neben dem Repo
git fetch origin
git worktree add ../chess-coach-a-import -b a/chesscom-import origin/main

git worktree list                          # alle Worktrees anzeigen
git worktree remove ../chess-coach-a-import   # nach dem Merge aufräumen
```

Nie zwei Claude-Sessions im selben Ordner starten.

## Täglich aktualisieren

```bash
git fetch origin
git rebase origin/main
# nach dem Rebase eines bereits gepushten Branches:
git push --force-with-lease
```

## Commits

Conventional Commits auf Englisch, z. B. `feat(importer): fetch monthly archives sequentially`.

## Reviews

- **Leandro ist Repo-Owner und gibt jeden PR nach `main` frei** (über `CODEOWNERS` und das Ruleset erzwungen).
- Justins PRs: Leandro muss approven, erst dann ist der Merge möglich.
- Leandros eigene PRs: Auf GitHub kann niemand den eigenen PR approven. Leandro merged sie über den Bypass im Ruleset (gilt nur für PRs, direkte Pushes auf `main` bleiben gesperrt). Justin kann trotzdem drüberschauen und kommentieren.
- `contracts/`, CI und Root-`CLAUDE.md`: vorher inhaltlich mit Justin abstimmen.
- Vor dem PR: Tests und Linter des eigenen Ordners lokal grün.
