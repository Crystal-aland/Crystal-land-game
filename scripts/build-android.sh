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
      ANDROID_*) export "$key=$value" ;;
    esac
  done < <(grep -E '^ANDROID_[A-Z0-9_]+=' .env || true)
fi

node scripts/android-sync.mjs

(
  cd android
  ./gradlew --no-daemon assembleRelease
)

APK_SRC="android/app/build/outputs/apk/release/app-release.apk"
mkdir -p dist
cp "$APK_SRC" dist/crystal-land-android.apk
echo "APK written to dist/crystal-land-android.apk"
