#!/usr/bin/env node
/**
 * Draw icons/icon-{16,48,128}.png from scripts/icon-sources/*.svg with a local Chrome.
 * Set CHROME_PATH if Chrome is not in the default macOS location.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
// The face is unreadable at toolbar size, so the smallest icon has its own simpler drawing
const ICONS = [
  { size: 16, source: 'icon-small.svg' },
  { size: 48, source: 'icon.svg' },
  { size: 128, source: 'icon.svg' }
];

const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsl-icons-'));
for (const { size, source } of ICONS) {
  const svg = fs.readFileSync(path.join(ROOT, 'scripts/icon-sources', source), 'base64');
  const page = path.join(workDir, `${size}.html`);
  const styles = `margin:0;background:url(data:image/svg+xml;base64,${svg}) 0 0/${size}px ${size}px no-repeat`;
  fs.writeFileSync(page, `<!doctype html><body style="${styles}">`);
  execFileSync(
    CHROME,
    [
      '--headless',
      '--hide-scrollbars',
      '--default-background-color=00000000',
      `--user-data-dir=${path.join(workDir, 'profile')}`,
      `--window-size=${size},${size}`,
      `--screenshot=${path.join(ROOT, 'icons', `icon-${size}.png`)}`,
      `file://${page}`
    ],
    { stdio: 'ignore' }
  );
  console.log(`Generated icons/icon-${size}.png`);
}
fs.rmSync(workDir, { recursive: true, force: true });
