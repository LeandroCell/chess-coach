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

- Die jeweils andere Person reviewt jeden PR (über `CODEOWNERS` erzwungen).
- `contracts/`, CI, `CODEOWNERS` und Root-`CLAUDE.md` brauchen die Freigabe beider.
- Vor dem PR: Tests und Linter des eigenen Ordners lokal grün.
