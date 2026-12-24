#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STAGING_DIR="$ROOT_DIR/.safari-stage"
OUT_DIR="$ROOT_DIR/ios-safari"

if ! xcrun --find safari-web-extension-converter >/dev/null 2>&1; then
  echo "Error: Xcode (with safari-web-extension-converter) is not active." >&2
  echo "1. Install Xcode from the Mac App Store." >&2
  echo "2. Run: sudo xcode-select -s /Applications/Xcode.app/Contents/Developer" >&2
  echo "3. Re-run: $0" >&2
  exit 1
fi

# Verify extension first
node "$ROOT_DIR/scripts/verify.mjs"

# Stage only clean runtime files (exclude docs/scripts/dist)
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
  --bundle-identifier "online.cuongcody.dual-subtitle-learner" \
  --swift \
  --ios-only \
  --copy-resources \
  --force \
  --no-prompt

rm -rf "$STAGING_DIR"
echo "✅ Generated iOS Safari Web Extension Xcode project at: $OUT_DIR"
