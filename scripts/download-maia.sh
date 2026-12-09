#!/usr/bin/env bash
# Download Maia network weights into engines/maia/.
#
# Source (checked 2026-12-09): https://github.com/CSSLab/maia-chess
#   Weights: maia-1100.pb.gz ... maia-1900.pb.gz (9 files, steps of 100)
#   URL pattern: https://github.com/CSSLab/maia-chess/releases/download/v1.0/maia-XXXX.pb.gz
#   Usage per README: run with Lc0 and search disabled -> UCI "go nodes 1".
#     lc0 --weights=engines/maia/maia-1500.pb.gz
# License: GPL-3.0. Weights stay local (engines/ and *.pb.gz are in .gitignore).
#
# Lc0 itself is NOT downloaded here. Get it from
#   https://github.com/LeelaChessZero/lc0/releases/latest   (v0.32.1 as of 2026-12-09)
# and set LC0_PATH in backend/.env. Asset names not yet checked.
#
# Usage: scripts/download-maia.sh [rating ...]   (default: all)
set -euo pipefail

BASE="https://github.com/CSSLab/maia-chess/releases/download/v1.0"
DEST="$(dirname "$0")/../engines/maia"
mkdir -p "$DEST"

RATINGS=("$@")
[ ${#RATINGS[@]} -eq 0 ] && RATINGS=(1100 1200 1300 1400 1500 1600 1700 1800 1900)

for r in "${RATINGS[@]}"; do
  echo "Downloading maia-$r.pb.gz ..."
  curl -fL --retry 3 -o "$DEST/maia-$r.pb.gz" "$BASE/maia-$r.pb.gz"
done
echo "Done: $DEST"
