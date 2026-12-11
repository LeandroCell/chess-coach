#!/usr/bin/env bash
# Download the Lichess opening list into backend/data/openings/ (about 400 KB).
#
# Source (checked 2026-12-11): https://github.com/lichess-org/chess-openings
#   a.tsv ... e.tsv with the columns eco, name, pgn; license CC0-1.0.
# The backend names games by these lines (backend/openings/book.py). Without them it keeps
# the rough name from Chess.com.
#
# Usage: scripts/download-openings.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BASE="https://raw.githubusercontent.com/lichess-org/chess-openings/master"
DEST="$ROOT/backend/data/openings"
mkdir -p "$DEST"

for part in a b c d e; do
  echo "Downloading $part.tsv ..."
  curl -fsSL --retry 3 -o "$DEST/$part.tsv" "$BASE/$part.tsv"
done
echo "Done: $DEST"
