#!/usr/bin/env node
/**
 * Multi-browser build & packaging script for Watchword CC.
 * Generates:
 *   - dist/dual-subtitle-learner-v<VER>-chrome.zip   (Chrome, Brave, Opera, Vivaldi, Arc, Coc Coc)
 *   - dist/dual-subtitle-learner-v<VER>-edge.zip     (Microsoft Edge Add-ons)
 *   - dist/dual-subtitle-learner-v<VER>-store.zip    (Chrome Web Store upload)
 *   - dist/dual-subtitle-learner-v<VER>-firefox.zip  (Firefox Desktop & Firefox Android, MV3)
 *   - dist/firefox/                                  (Unpacked Firefox build for about:debugging)
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const RUNTIME_ENTRIES = ['icons', 'shared', 'background', 'content', 'popup', 'vendor'];

const baseManifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
const version = baseManifest.version;

function copyRecursive(src, dest) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      if (entry === '.DS_Store' || entry === 'Thumbs.db' || entry.endsWith('.map')) continue;
      copyRecursive(path.join(src, entry), path.join(dest, entry));
    }
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

function buildFirefoxManifest(manifest) {
  // Firefox has its own ID below
  const { key, ...ff } = JSON.parse(JSON.stringify(manifest));
  // Firefox MV3 uses background.scripts (event page) instead of service_worker
  ff.background = {
    scripts: ['background/index.js'],
    type: 'module'
  };
  // Required by AMO & enables Firefox Desktop + Firefox Android (128+ supports content_scripts world: "MAIN")
  ff.browser_specific_settings = {
    gecko: {
      id: 'watchword-cc@extension',
      strict_min_version: '128.0'
    },
    gecko_android: {
      strict_min_version: '128.0'
    }
  };
  return ff;
}

function zipDir(dirPath, outZipPath) {
  if (fs.existsSync(outZipPath)) fs.unlinkSync(outZipPath);
  execFileSync('zip', ['-r', '-q', outZipPath, '.'], { cwd: dirPath, stdio: 'inherit' });
}

function stageBuild(stageDir, manifestObj) {
  fs.rmSync(stageDir, { recursive: true, force: true });
  fs.mkdirSync(stageDir, { recursive: true });
  fs.writeFileSync(path.join(stageDir, 'manifest.json'), JSON.stringify(manifestObj, null, 2) + '\n', 'utf8');
  for (const entry of RUNTIME_ENTRIES) {
    copyRecursive(path.join(ROOT, entry), path.join(stageDir, entry));
  }
}

function main() {
  // 1. Run verification first
  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'verify.mjs')], { stdio: 'inherit' });

  fs.mkdirSync(DIST, { recursive: true });

  // 2. Chromium build (Chrome / Brave / Opera / Vivaldi / Arc / Edge)
  const chromiumStage = path.join(DIST, '.stage-chromium');
  stageBuild(chromiumStage, baseManifest);

  const chromeZip = path.join(DIST, `dual-subtitle-learner-v${version}-chrome.zip`);
  const edgeZip = path.join(DIST, `dual-subtitle-learner-v${version}-edge.zip`);
  const compatZip = path.join(DIST, `dual-subtitle-learner-v${version}.zip`);

  zipDir(chromiumStage, chromeZip);
  fs.copyFileSync(chromeZip, edgeZip);
  fs.copyFileSync(chromeZip, compatZip);
  fs.rmSync(chromiumStage, { recursive: true, force: true });

  // The store gives its own ID and refuses a manifest with a key
  const { key, ...storeManifest } = baseManifest;
  const storeStage = path.join(DIST, '.stage-store');
  const storeZip = path.join(DIST, `dual-subtitle-learner-v${version}-store.zip`);
  stageBuild(storeStage, storeManifest);
  zipDir(storeStage, storeZip);
  fs.rmSync(storeStage, { recursive: true, force: true });

  // 3. Firefox build (Desktop + Android MV3)
  const firefoxDir = path.join(DIST, 'firefox');
  const firefoxManifest = buildFirefoxManifest(baseManifest);
  stageBuild(firefoxDir, firefoxManifest);

  // Sanity-check Firefox manifest
  if (!Array.isArray(firefoxManifest.background?.scripts) || !firefoxManifest.browser_specific_settings?.gecko?.id) {
    throw new Error('Generated Firefox manifest is missing required gecko or background.scripts fields');
  }

  const firefoxZip = path.join(DIST, `dual-subtitle-learner-v${version}-firefox.zip`);
  zipDir(firefoxDir, firefoxZip);

  const fmtSize = (p) => `${(fs.statSync(p).size / 1024).toFixed(1)} KB`;
  console.log('\n✅ Built multi-browser packages:');
  console.log(`   • Chrome / Brave / Opera / Vivaldi: ${path.relative(ROOT, chromeZip)} (${fmtSize(chromeZip)})`);
  console.log(`   • Microsoft Edge:                   ${path.relative(ROOT, edgeZip)} (${fmtSize(edgeZip)})`);
  console.log(`   • Chrome Web Store upload:          ${path.relative(ROOT, storeZip)} (${fmtSize(storeZip)})`);
  console.log(`   • Firefox (Desktop & Android):      ${path.relative(ROOT, firefoxZip)} (${fmtSize(firefoxZip)})`);
  console.log(`   • Firefox (Unpacked for testing):   ${path.relative(ROOT, firefoxDir)}/`);
}

main();
