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

- **Jeder PR braucht grüne Pflicht-Checks** (`backend`, `web`, `engine`, vom Ruleset erzwungen). Ein Check, dessen Ordner der PR nicht berührt, ist nach wenigen Sekunden grün.
- **PRs im eigenen Ordner** (`backend/` bzw. `web/`, dazu z. B. `docs/roadmap.md`) merged die Person selbst, sobald alles grün ist. Die andere Person kann vorher drüberschauen und kommentieren.
- **PRs mit geteilten Dateien** (`contracts/`, `.github/`, `scripts/`, Root-Dateien, `docs/decisions.md`, siehe `CODEOWNERS`): Leandro muss approven. Leandros eigene PRs dieser Art merged er über den Bypass im Ruleset (GitHub erlaubt kein Approval des eigenen PRs), nachdem Justin inhaltlich zugestimmt hat und die Checks grün sind.
- Direkte Pushes auf `main` sind für beide gesperrt.
- Vor dem PR: Tests und Linter des eigenen Ordners lokal grün.
