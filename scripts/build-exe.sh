#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

APP_VER="$(node -e "const s=require('fs').readFileSync('src/utils/storageMigration.ts','utf8'); const m=s.match(/APP_VERSION\\s*=\\s*'([^']+)'/); if(!m) process.exit(1); console.log(m[1]);")"
APP_VER_TAG="v${APP_VER}"
APP_NUMERIC_VER="$APP_VER"
if echo "$APP_NUMERIC_VER" | grep -qE '^[0-9]+\.[0-9]+$'; then
  APP_NUMERIC_VER="${APP_NUMERIC_VER}.0"
elif ! echo "$APP_NUMERIC_VER" | grep -qE '^[0-9]+\.[0-9]+\.[0-9]+$'; then
  APP_NUMERIC_VER="1.8.0"
fi

echo "Building Dnevnik DZ ${APP_VER_TAG} (Windows NSIS numeric version: ${APP_NUMERIC_VER})..."

echo "1. Preparing desktop icon assets..."
mkdir -p electron exe
cp public/pwa-512x512.png electron/icon.png
if [ ! -f electron/icon.ico ] && command -v convert >/dev/null 2>&1; then
  convert public/pwa-512x512.png -define icon:auto-resize=256,128,64,48,32,16 electron/icon.ico
fi

echo "2. Building Vite production bundle..."
npm run build

echo "3. Packaging Windows x64 Electron app (win-unpacked)..."
rm -rf release-win
timeout 240 npx electron-builder --win --dir --x64 --config electron-builder.yml --publish never

echo "4. Locating native 7zz, makensis, and nsis7z plugin from electron-builder cache..."
CACHE_DIR="${XDG_CACHE_HOME:-$HOME/.cache}/electron-builder"

SEVENZIP_BIN="$(find "$CACHE_DIR" -path "*/7zip-linux-x64-*/bin/7zz" -type f | sed -n '1p' || true)"
if [ -z "$SEVENZIP_BIN" ]; then
  SEVENZIP_BIN="$(command -v 7zz || command -v 7z || true)"
fi
MAKENSIS_BIN="$(find "$CACHE_DIR" -path "*/linux/makensis" -type f | sed -n '1p' || true)"
NSIS_PLUGIN_DIR="$(find "$CACHE_DIR" -path "*/plugins/x86-unicode" -type d | sed -n '1p' || true)"

if [ -z "$SEVENZIP_BIN" ] || [ -z "$MAKENSIS_BIN" ] || [ -z "$NSIS_PLUGIN_DIR" ]; then
  echo "ERROR: Required NSIS / 7zz tools not found in $CACHE_DIR" >&2
  exit 1
fi

NSIS_DIR="$(cd "$(dirname "$MAKENSIS_BIN")/.." && pwd)"
chmod +x "$MAKENSIS_BIN" "$SEVENZIP_BIN"

echo "5. Creating compressed Windows payload archive (app-payload.7z)..."
rm -f release-win/app-payload.7z
(
  cd release-win/win-unpacked
  timeout 300 "$SEVENZIP_BIN" a -t7z -m0=lzma2 -mx=1 -mmt=1 ../app-payload.7z . >/dev/null
)

echo "6. Compiling Russian Windows installer (exe/DnevnikDZ-Setup-${APP_VER_TAG}.exe)..."
rm -f exe/DnevnikDZ-Setup*.exe exe/DnevnikDZ-Portable*.exe
NSISDIR="$NSIS_DIR" timeout 180 "$MAKENSIS_BIN" \
  -DAPP_VERSION="$APP_NUMERIC_VER" \
  -DPLUGIN_DIR="$NSIS_PLUGIN_DIR" \
  -DPAYLOAD_ARCHIVE="$ROOT_DIR/release-win/app-payload.7z" \
  -DOUT_FILE="$ROOT_DIR/exe/DnevnikDZ-Setup-${APP_VER_TAG}.exe" \
  -DICON_FILE="$ROOT_DIR/electron/icon.ico" \
  "$ROOT_DIR/electron/installer.nsi"

echo "7. Cleaning temporary build artifacts..."
rm -rf release-win

echo "8. Ready Windows installer (${APP_VER_TAG}):"
ls -lh exe/
