#!/usr/bin/env bash
# Download the latest Stockfish release into engines/stockfish/.
#
# Source (checked 2026-12-09): https://github.com/official-stockfish/Stockfish/releases/latest
#   Latest at that time: Stockfish 19 (tag sf_19). Since SF 19 the release binaries are
#   "universal" (detect CPU features at runtime), so no AVX2/AVX-512 choice is needed.
#   Asset names (from https://stockfishchess.org/download/):
#     Windows x86-64: stockfish-windows-x86-64-universal.zip
#     Linux   x86-64: stockfish-linux-x86-64-universal.tar.gz
#   macOS: see the release page (not checked).
#
# License: GPL-3.0. Binary stays local (engines/ is in .gitignore).
# After download set STOCKFISH_PATH in backend/.env to the extracted binary.
set -euo pipefail

BASE="https://github.com/official-stockfish/Stockfish/releases/latest/download"
DEST="$(dirname "$0")/../engines/stockfish"
mkdir -p "$DEST"

case "$(uname -s)" in
  MINGW*|MSYS*|CYGWIN*) ASSET="stockfish-windows-x86-64-universal.zip" ;;
  Linux*)               ASSET="stockfish-linux-x86-64-universal.tar.gz" ;;
  *) echo "Unsupported OS - download manually from the release page."; exit 1 ;;
esac

echo "Downloading $BASE/$ASSET ..."
curl -fL --retry 3 -o "$DEST/$ASSET" "$BASE/$ASSET"

case "$ASSET" in
  *.zip)    unzip -o "$DEST/$ASSET" -d "$DEST" ;;
  *.tar.gz) tar -xzf "$DEST/$ASSET" -C "$DEST" ;;
esac
echo "Done. Binary is somewhere below $DEST - set STOCKFISH_PATH accordingly."
