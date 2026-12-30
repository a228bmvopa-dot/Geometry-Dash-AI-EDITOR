#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export JAVA_HOME="${JAVA_HOME:-/usr/lib/jvm/java-17-openjdk-amd64}"
export ANDROID_HOME="${ANDROID_HOME:-/opt/android-sdk}"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/build-tools/34.0.0:/opt/gradle/gradle-8.9/bin:$PATH"

cd "$ROOT_DIR"

echo "1. Building Vite production bundle..."
npm run build

echo "2. Syncing web assets and icons into Android project..."
rm -rf android/app/src/main/assets
mkdir -p android/app/src/main/assets
cp -r dist/* android/app/src/main/assets/
rm -rf android/app/src/main/assets/downloads android/app/src/main/assets/assets/aistudio

mkdir -p android/app/src/main/res/mipmap-xxhdpi android/app/src/main/res/mipmap-xxxhdpi
cp public/pwa-192x192.png android/app/src/main/res/mipmap-xxhdpi/ic_launcher.png
cp public/pwa-512x512.png android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png

echo "3. Ensuring release keystore exists..."
KEYSTORE_PATH="android/app/release-keystore.jks"
if [ ! -f "$KEYSTORE_PATH" ]; then
  keytool -genkeypair -v \
    -keystore "$KEYSTORE_PATH" \
    -storepass dnevnikdz_store \
    -alias dnevnikdz \
    -keypass dnevnikdz_store \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -dname "CN=DnevnikDZ, OU=TM425, O=Student, L=Moscow, ST=Moscow, C=RU"
fi

echo "4. Compiling signed Android Release APK..."
cd android
echo "sdk.dir=$ANDROID_HOME" > local.properties
export GRADLE_OPTS="${GRADLE_OPTS:--Xmx1024m -XX:+UseG1GC}"
gradle --no-daemon --no-parallel -Dorg.gradle.workers.max=1 assembleRelease -x lintVitalRelease -x lintVitalAnalyzeRelease

cd "$ROOT_DIR"
mkdir -p апк public/downloads
cp android/app/build/outputs/apk/release/app-release.apk апк/dnevnik-dz.apk
cp android/app/build/outputs/apk/release/app-release.apk public/downloads/dnevnik-dz.apk

echo "5. Verifying APK signature..."
apksigner verify --print-certs апк/dnevnik-dz.apk | sed -n '1,5p'
aapt dump badging апк/dnevnik-dz.apk | sed -n '1,2p'
ls -lh апк/dnevnik-dz.apk public/downloads/dnevnik-dz.apk
