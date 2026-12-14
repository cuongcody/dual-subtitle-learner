#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

VERSION="$(node -p "require('./manifest.json').version")"
OUT_DIR="$ROOT_DIR/dist"
OUT_FILE="$OUT_DIR/dual-subtitle-learner-v${VERSION}.zip"

mkdir -p "$OUT_DIR"
rm -f "$OUT_FILE"

# Verify before packaging
node "$ROOT_DIR/scripts/verify.mjs"

# Package only runtime extension files required by Chrome
zip -r "$OUT_FILE" \
  manifest.json \
  icons \
  shared \
  background \
  content \
  popup \
  -x "*.DS_Store" \
  -x "Thumbs.db" \
  -x "*.map"

echo "✅ Created Chrome Web Store package: $OUT_FILE ($(du -h "$OUT_FILE" | cut -f1))"
echo "Contents:"
unzip -l "$OUT_FILE"
