#!/usr/bin/env bash
# Download the Maia network weights into engines/maia/ and, on Windows, Lc0 into engines/lc0/.
#
# Maia (checked 2026-12-09): https://github.com/CSSLab/maia-chess
#   Weights: maia-1100.pb.gz ... maia-1900.pb.gz (9 files, steps of 100)
#   URL pattern: https://github.com/CSSLab/maia-chess/releases/download/v1.0/maia-XXXX.pb.gz
#   Usage per README: run with Lc0 and search disabled -> UCI "go nodes 1".
# Lc0 (checked 2026-12-11): https://github.com/LeelaChessZero/lc0/releases (v0.32.1)
#   Windows CPU build lc0-v0.32.1-windows-cpu-dnnl.zip (for CPUs from about 2009; for
#   older ones use LC0_ASSET=lc0-v0.32.1-windows-cpu-openblas.zip). Linux and macOS have no
#   ready build: build Lc0 from source and set LC0_PATH yourself.
# Licenses: Maia and Lc0 are GPL-3.0. Everything stays local (engines/ is in .gitignore).
#
# Usage: scripts/download-maia.sh [rating ...]   (default: all nets)
# Then set LC0_PATH (and MAIA_WEIGHTS_DIR if not engines/maia) in backend/.env.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BASE="https://github.com/CSSLab/maia-chess/releases/download/v1.0"
DEST="$ROOT/engines/maia"
mkdir -p "$DEST"

RATINGS=("$@")
[ ${#RATINGS[@]} -eq 0 ] && RATINGS=(1100 1200 1300 1400 1500 1600 1700 1800 1900)

for r in "${RATINGS[@]}"; do
  echo "Downloading maia-$r.pb.gz ..."
  curl -fL --retry 3 -o "$DEST/maia-$r.pb.gz" "$BASE/maia-$r.pb.gz"
done
echo "Maia nets: $DEST"

case "$(uname -s)" in
  MINGW*|MSYS*|CYGWIN*) ;;
  *)
    echo "Lc0: no ready build for this OS - build it from source and set LC0_PATH."
    exit 0
    ;;
esac

LC0_VERSION="${LC0_VERSION:-v0.32.1}"
LC0_ASSET="${LC0_ASSET:-lc0-$LC0_VERSION-windows-cpu-dnnl.zip}"
LC0_DEST="$ROOT/engines/lc0"
mkdir -p "$LC0_DEST"
URL="https://github.com/LeelaChessZero/lc0/releases/download/$LC0_VERSION/$LC0_ASSET"
echo "Downloading $URL ..."
curl -fL --retry 3 -o "$LC0_DEST/$LC0_ASSET" "$URL"

# Same fallbacks as scripts/download-stockfish.sh: Git Bash has no unzip.
WIN_TAR="${WIN_TAR:-${SYSTEMROOT:-C:/Windows}/System32/tar.exe}"
if command -v unzip >/dev/null 2>&1; then
  unzip -o "$LC0_DEST/$LC0_ASSET" -d "$LC0_DEST"
elif [ -x "$WIN_TAR" ]; then
  "$WIN_TAR" -xf "$LC0_DEST/$LC0_ASSET" -C "$LC0_DEST"
else
  powershell -NoProfile -Command "Expand-Archive -Force -LiteralPath '$(cygpath -w "$LC0_DEST/$LC0_ASSET")' -DestinationPath '$(cygpath -w "$LC0_DEST")'"
fi

echo "Done. Add to backend/.env:"
echo "LC0_PATH=$(cygpath -m "$LC0_DEST/lc0.exe" 2>/dev/null || echo "$LC0_DEST/lc0.exe")"
