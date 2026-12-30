#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

BUILD_DIR="$ROOT_DIR/extension-build"
OUT_DIR="$ROOT_DIR/расширение"
OUT_ZIP="$OUT_DIR/dnevnik-dz-extension.zip"

echo "1. Building Vite production bundle..."
npm run build

echo "2. Preparing Manifest V3 extension folder..."
rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR/app" "$BUILD_DIR/icons" "$OUT_DIR"

cp -r dist/* "$BUILD_DIR/app/"
rm -rf \
  "$BUILD_DIR/app/downloads" \
  "$BUILD_DIR/app/assets/aistudio" \
  "$BUILD_DIR/app/sw.js" \
  "$BUILD_DIR/app/registerSW.js" \
  "$BUILD_DIR/app"/workbox-*.js \
  "$BUILD_DIR/app/manifest.webmanifest"
find "$BUILD_DIR/app" -type f \( -name '*.apk' -o -name '*.exe' \) -delete

cp extension/popup.html extension/popup.js extension/popup.css extension/УСТАНОВКА.txt "$BUILD_DIR/"

# Copy icons in exact dimensions (use ImageMagick if present, otherwise copy clean RGBA PNGs).
if [ -f src-tauri/icons/32x32.png ]; then
  cp src-tauri/icons/32x32.png "$BUILD_DIR/icons/32.png"
  cp src-tauri/icons/128x128.png "$BUILD_DIR/icons/128.png"
else
  cp public/pwa-192x192.png "$BUILD_DIR/icons/32.png"
  cp public/pwa-192x192.png "$BUILD_DIR/icons/128.png"
fi
cp public/pwa-192x192.png "$BUILD_DIR/icons/192.png"
cp public/pwa-512x512.png "$BUILD_DIR/icons/512.png"

echo "3. Generating manifest.json and MV3-compliant app/index.html..."
npx --yes tsx -e "
import fs from 'node:fs';
import { APP_VERSION } from './src/utils/storageMigration';
import { buildExtensionManifest, rewriteHtmlForExtensionCsp } from './src/utils/extensionManifestLogic';

const manifest = buildExtensionManifest(APP_VERSION);
fs.writeFileSync('$BUILD_DIR/manifest.json', JSON.stringify(manifest, null, 2) + '\n', 'utf8');

const indexPath = '$BUILD_DIR/app/index.html';
const rawHtml = fs.readFileSync(indexPath, 'utf8');
const { html, bootScript } = rewriteHtmlForExtensionCsp(rawHtml);
fs.writeFileSync(indexPath, html, 'utf8');
if (bootScript) {
  fs.writeFileSync('$BUILD_DIR/app/theme-boot.js', bootScript + '\n', 'utf8');
}
console.log('Generated MV3 manifest v' + manifest.version + ' (bootScript extracted: ' + Boolean(bootScript) + ')');
"

echo "4. Packing ZIP archive ($OUT_ZIP)..."
rm -f "$OUT_ZIP"
if command -v zip >/dev/null 2>&1; then
  (cd "$BUILD_DIR" && zip -qr -9 "$OUT_ZIP" .)
elif command -v python3 >/dev/null 2>&1; then
  python3 - "$BUILD_DIR" "$OUT_ZIP" <<'PY'
import os, sys, zipfile
src, dst = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(dst, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
    for root, _, files in os.walk(src):
        for fn in files:
            full = os.path.join(root, fn)
            rel = os.path.relpath(full, src)
            zf.write(full, rel)
PY
else
  echo "ERROR: Neither zip nor python3 found to pack extension archive." >&2
  exit 1
fi

echo "5. Cleaning temporary build folder..."
rm -rf "$BUILD_DIR"

echo "6. Ready browser extension archive:"
ls -lh "$OUT_ZIP"
