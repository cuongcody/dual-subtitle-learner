#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STAGING_DIR="$ROOT_DIR/.safari-macos-stage"
OUT_DIR="$ROOT_DIR/macos-safari"

if ! xcrun --find safari-web-extension-converter >/dev/null 2>&1; then
  echo "Error: Xcode (with safari-web-extension-converter) is not active." >&2
  exit 1
fi

node "$ROOT_DIR/scripts/verify.mjs"

rm -rf "$STAGING_DIR" "$OUT_DIR"
mkdir -p "$STAGING_DIR"
cp -R "$ROOT_DIR/manifest.json" \
      "$ROOT_DIR/icons" \
      "$ROOT_DIR/shared" \
      "$ROOT_DIR/background" \
      "$ROOT_DIR/content" \
      "$ROOT_DIR/popup" \
      "$ROOT_DIR/vendor" \
      "$STAGING_DIR/"

xcrun safari-web-extension-converter "$STAGING_DIR" \
  --project-location "$OUT_DIR" \
  --app-name "Dual Subtitle Learner" \
  --bundle-identifier "online.cuongcody.dualsubstudio.macos" \
  --swift \
  --macos-only \
  --copy-resources \
  --force \
  --no-prompt

rm -rf "$STAGING_DIR"
echo "✅ Generated macOS Safari Web Extension Xcode project at: $OUT_DIR"
