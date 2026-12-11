#!/usr/bin/env bash
# Builds a shareable arm64 release APK into dist/.
# Signing: release uses android/app/debug.keystore (stable, fine for private testers; updates an installed debug build in place).
# EXPO_PUBLIC_* values are inlined from .env when Gradle bundles JS, so keys must be in .env before building.
# JDK 21 is required: Android Studio's bundled JDK 25 breaks the react-native-worklets CMake step.
set -euo pipefail

export JAVA_HOME="/c/Program Files/Microsoft/jdk-21.0.13.21-hotspot"
export PATH="$JAVA_HOME/bin:$PATH"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT/android"
./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a

cd "$ROOT"
VERSION="$(node -p "require('./app.json').expo.version")"
OUT="dist/TabKeep-v${VERSION}-$(date +%Y%m%d-%H%M).apk"
mkdir -p dist
cp android/app/build/outputs/apk/release/app-release.apk "$OUT"

echo "APK: $ROOT/$OUT ($(du -h "$OUT" | cut -f1))"
