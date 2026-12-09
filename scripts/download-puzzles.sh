#!/usr/bin/env bash
# Download the Lichess puzzle database (CC0) into data/puzzles/.
#
# Source (checked 2026-12-09): https://database.lichess.org/  -> section "Puzzles"
#   File:   lichess_db_puzzle.csv.zst  (zstd-compressed CSV, several hundred MB)
#   Header: PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags,DailyDate
#   Note:   FEN is the position BEFORE the opponent's move. The first UCI move in "Moves"
#           is the opponent's move; the solution starts with the second move.
#
# Requires: curl, zstd (Windows: e.g. `winget install zstd` or use Git Bash + zstd).
# Placeholder: run manually; the backend importer (phase 3) reads the CSV from data/puzzles/.
set -euo pipefail

URL="https://database.lichess.org/lichess_db_puzzle.csv.zst"
DEST="$(dirname "$0")/../data/puzzles"

mkdir -p "$DEST"
echo "Downloading $URL ..."
curl -fL --retry 3 -o "$DEST/lichess_db_puzzle.csv.zst" "$URL"

if command -v zstd >/dev/null 2>&1; then
  zstd -d -f "$DEST/lichess_db_puzzle.csv.zst" -o "$DEST/lichess_db_puzzle.csv"
  echo "Done: $DEST/lichess_db_puzzle.csv"
else
  echo "zstd not found - file left compressed: $DEST/lichess_db_puzzle.csv.zst"
fi
