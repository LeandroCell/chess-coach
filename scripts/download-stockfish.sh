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
# After download set STOCKFISH_PATH in backend/.env to the path this script prints.
#
# Windows: Git for Windows has no unzip and its GNU tar cannot read ZIP files, so the
# script falls back to Windows' own tar.exe (bsdtar, Windows 10+; path overridable with
# WIN_TAR) or PowerShell.
set -euo pipefail

BASE="https://github.com/official-stockfish/Stockfish/releases/latest/download"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEST="$ROOT/engines/stockfish"
mkdir -p "$DEST"

case "$(uname -s)" in
  MINGW*|MSYS*|CYGWIN*) ASSET="stockfish-windows-x86-64-universal.zip" ;;
  Linux*)               ASSET="stockfish-linux-x86-64-universal.tar.gz" ;;
  *) echo "Unsupported OS - download manually from the release page."; exit 1 ;;
esac

echo "Downloading $BASE/$ASSET ..."
curl -fL --retry 3 -o "$DEST/$ASSET" "$BASE/$ASSET"

unpack_zip() {
  local zip="$1" dir="$2"
  local win_tar="${WIN_TAR:-${SYSTEMROOT:-C:/Windows}/System32/tar.exe}"
  if command -v unzip >/dev/null 2>&1; then
    unzip -o "$zip" -d "$dir"
  elif [ -x "$win_tar" ]; then
    "$win_tar" -xf "$zip" -C "$dir"
  elif command -v powershell >/dev/null 2>&1; then
    powershell -NoProfile -Command "Expand-Archive -Force -LiteralPath '$(cygpath -w "$zip")' -DestinationPath '$(cygpath -w "$dir")'"
  else
    echo "Cannot unpack $zip: install unzip or unpack it manually."; exit 1
  fi
}

case "$ASSET" in
  *.zip)    unpack_zip "$DEST/$ASSET" "$DEST" ;;
  *.tar.gz) tar -xzf "$DEST/$ASSET" -C "$DEST" ;;
esac

BINARY="$(find "$DEST" -type f \( -name 'stockfish*.exe' -o -name 'stockfish-*' \) \
  ! -name '*.zip' ! -name '*.tar.gz' | head -n 1)"
if [ -z "$BINARY" ]; then
  echo "Done, but no binary found below $DEST - set STOCKFISH_PATH manually."
  exit 0
fi
chmod +x "$BINARY" 2>/dev/null || true
# Git Bash: C:/... form, which Python on Windows understands.
if command -v cygpath >/dev/null 2>&1; then BINARY="$(cygpath -m "$BINARY")"; fi
echo "Done. Put this line into backend/.env:"
echo "STOCKFISH_PATH=$BINARY"
