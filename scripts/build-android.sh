#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

if [ -z "${JAVA_HOME:-}" ] && [ -d "$HOME/.local/jdk" ]; then
  JAVA_HOME="$(find "$HOME/.local/jdk" -maxdepth 1 -type d -name 'jdk-*' | sort | tail -1)"
  export JAVA_HOME
fi
if [ -n "${JAVA_HOME:-}" ]; then
  export PATH="$JAVA_HOME/bin:$PATH"
fi

if [ -z "${ANDROID_HOME:-}" ]; then
  if [ -d "$HOME/Android/Sdk" ]; then
    export ANDROID_HOME="$HOME/Android/Sdk"
  elif [ -d "${ANDROID_SDK_ROOT:-}" ]; then
    export ANDROID_HOME="$ANDROID_SDK_ROOT"
  fi
fi
if [ -n "${ANDROID_HOME:-}" ]; then
  export ANDROID_SDK_ROOT="$ANDROID_HOME"
  export PATH="$ANDROID_HOME/platform-tools:$PATH"
fi

if [ -f .env ]; then
  while IFS='=' read -r key value; do
    case "$key" in
      ANDROID_*|CAPACITOR_SERVER_URL) export "$key=$value" ;;
    esac
  done < <(grep -E '^(ANDROID_[A-Z0-9_]+|CAPACITOR_SERVER_URL)=' .env || true)
fi

node scripts/android-sync.mjs

(
  cd android
  ./gradlew --no-daemon assembleRelease
)

APK_SRC="android/app/build/outputs/apk/release/app-release.apk"
mkdir -p dist
cp "$APK_SRC" dist/crystal-land-android.apk

# Gradle skips JAR (v1) signing when minSdk >= 24, which some OEM installers and
# older devices reject with a generic "App not installed". Re-sign with all three
# schemes so the universal APK installs as widely as possible.
if [ -n "${ANDROID_KEYSTORE_PATH:-}" ] && [ -n "${ANDROID_HOME:-}" ]; then
  BUILD_TOOLS="$(find "$ANDROID_HOME/build-tools" -maxdepth 1 -mindepth 1 -type d | sort -V | tail -1)"
  APKSIGNER="$BUILD_TOOLS/apksigner"
  if [ -x "$APKSIGNER" ]; then
    TMP_SIGNED="dist/.crystal-land-signed.apk"
    "$APKSIGNER" sign \
      --ks "$ANDROID_KEYSTORE_PATH" \
      --ks-key-alias "${ANDROID_KEY_ALIAS:-crystalland}" \
      --ks-pass "pass:${ANDROID_KEYSTORE_PASSWORD:-}" \
      --key-pass "pass:${ANDROID_KEY_PASSWORD:-}" \
      --v1-signing-enabled true \
      --v2-signing-enabled true \
      --v3-signing-enabled true \
      --min-sdk-version 24 \
      --out "$TMP_SIGNED" \
      dist/crystal-land-android.apk
    mv "$TMP_SIGNED" dist/crystal-land-android.apk
    rm -f dist/.crystal-land-signed.apk.idsig
    "$APKSIGNER" verify --print-certs dist/crystal-land-android.apk | grep -E "Verified using|SHA-256 digest" | head -5
  else
    echo "apksigner not found; keeping the Gradle-signed APK"
  fi
fi

echo "APK written to dist/crystal-land-android.apk"
