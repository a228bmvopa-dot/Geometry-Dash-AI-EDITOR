#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [ -f "$HOME/.cargo/env" ]; then
  # shellcheck disable=SC1091
  . "$HOME/.cargo/env"
fi

APP_VER="$(node -e "const s=require('fs').readFileSync('src/utils/storageMigration.ts','utf8'); const m=s.match(/APP_VERSION\\s*=\\s*'([^']+)'/); if(!m) process.exit(1); console.log(m[1]);")"
echo "Building Dnevnik DZ Tauri v2 (Windows x64) v${APP_VER}..."
echo "NOTE: Do not run inside Linux gVisor (cargo fetch hangs); use GitHub Actions windows-latest or a local PC."

echo "1. Preparing stripped frontend bundle (dist-tauri)..."
npm run build
rm -rf dist-tauri
cp -r dist dist-tauri
rm -rf dist-tauri/assets/aistudio dist-tauri/downloads
find dist-tauri -type f \( -name '*.apk' -o -name '*.exe' \) -delete

echo "2. Checking icons in src-tauri/icons/..."
mkdir -p src-tauri/icons exe
[ -f src-tauri/icons/icon.ico ] || cp -f electron/icon.ico src-tauri/icons/icon.ico
[ -f src-tauri/icons/icon.png ] || cp -f electron/icon.png src-tauri/icons/icon.png
ls -lh src-tauri/icons/

echo "3. Running Rust unit tests..."
cargo test --manifest-path src-tauri/Cargo.toml --lib

echo "4. Building Tauri v2 NSIS installer..."
npx --yes @tauri-apps/cli@2 build --bundles nsis

echo "5. Output EXE files:"
ls -lh src-tauri/target/release/bundle/nsis/*.exe
