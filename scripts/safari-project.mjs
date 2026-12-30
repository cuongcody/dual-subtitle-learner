#!/usr/bin/env node
/**
 * Puts the current extension into the Safari Xcode project.
 * A project that exists is updated in place: only the extension's files and the version change,
 * so the signing team and the app IDs stay. Without one, Xcode's converter creates it.
 *   node scripts/safari-project.mjs ios|macos
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { RUNTIME_ENTRIES, copyRecursive } from './extension-files.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP_NAME = 'Dual Subtitle Learner';
const PLATFORMS = {
  ios: { folder: 'ios-safari', flag: '--ios-only', bundleId: 'online.cuongcody.dualsubstudio.app' },
  macos: { folder: 'macos-safari', flag: '--macos-only', bundleId: 'online.cuongcody.dualsubstudio.macos' }
};
// Newer versions of Xcode write the first one
const PROJECT_FILES = ['project.xcproj', 'project.pbxproj'];

function stageExtension(dest) {
  // Safari has its own IDs, the key is for Chrome
  const { key, ...manifest } = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });
  fs.writeFileSync(path.join(dest, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  for (const entry of RUNTIME_ENTRIES) {
    copyRecursive(path.join(ROOT, entry), path.join(dest, entry));
  }
  return manifest.version;
}

function findProject(platform) {
  const appDir = path.join(ROOT, platform.folder, APP_NAME);
  const projectFile = PROJECT_FILES.map((name) => path.join(appDir, `${APP_NAME}.xcodeproj`, name)).find((file) =>
    fs.existsSync(file)
  );
  return projectFile && { projectFile, resources: path.join(appDir, `${APP_NAME} Extension`, 'Resources') };
}

export function updateSafariProject({ projectFile, resources }) {
  const project = fs.readFileSync(projectFile, 'utf8');
  const versionSetting = /("?MARKETING_VERSION"?\s*[:=]\s*"?)[\w.]+/g;
  if (!versionSetting.test(project)) {
    throw new Error(`No MARKETING_VERSION in ${projectFile}. Nothing was changed.`);
  }

  const next = `${resources}.next`;
  const version = stageExtension(next);
  fs.rmSync(resources, { recursive: true, force: true });
  fs.renameSync(next, resources);
  fs.writeFileSync(projectFile, project.replace(versionSetting, `$1${version}`), 'utf8');

  const missing = RUNTIME_ENTRIES.filter((entry) => !project.includes(`Resources/${entry}`));
  return { version, missing };
}

function createSafariProject(platform) {
  try {
    execFileSync('xcrun', ['--find', 'safari-web-extension-converter'], { stdio: 'ignore' });
  } catch {
    throw new Error(
      'Xcode is not active. Install it from the Mac App Store, then run:\n' +
        '  sudo xcode-select -s /Applications/Xcode.app/Contents/Developer'
    );
  }

  const stage = path.join(ROOT, `.${platform.folder}-stage`);
  stageExtension(stage);
  try {
    execFileSync(
      'xcrun',
      [
        'safari-web-extension-converter',
        stage,
        '--project-location',
        path.join(ROOT, platform.folder),
        '--app-name',
        APP_NAME,
        '--bundle-identifier',
        platform.bundleId,
        '--swift',
        platform.flag,
        '--copy-resources',
        '--no-open',
        '--no-prompt'
      ],
      { stdio: 'inherit' }
    );
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }

  const project = findProject(platform);
  if (!project) throw new Error(`The converter made no Xcode project in ${platform.folder}/.`);
  // The converter names the app after its title, but iOS and macOS want the extension's ID to start with the app's ID
  const settings = fs.readFileSync(project.projectFile, 'utf8');
  const appId = /("?PRODUCT_BUNDLE_IDENTIFIER"?\s*[:=]\s*"?)(?![\w.-]*\.Extension\b)[\w.-]+/g;
  fs.writeFileSync(project.projectFile, settings.replace(appId, `$1${platform.bundleId}`), 'utf8');
  return project;
}

function main() {
  const platform = PLATFORMS[process.argv[2]];
  if (!platform) throw new Error('Usage: node scripts/safari-project.mjs ios|macos');

  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'verify.mjs')], { stdio: 'inherit' });

  const existing = findProject(platform);
  if (!existing && fs.existsSync(path.join(ROOT, platform.folder))) {
    throw new Error(`${platform.folder}/ has no Xcode project. Move that folder away and run this again.`);
  }

  const project = existing || createSafariProject(platform);
  const { version, missing } = updateSafariProject(project);
  const xcodeproj = path.relative(ROOT, path.dirname(project.projectFile));
  console.log(`\n✅ ${existing ? 'Updated' : 'Created'} for version ${version}: ${xcodeproj}`);
  if (!existing) console.log('   In Xcode, choose your team for both targets under Signing & Capabilities.');
  if (missing.length) {
    console.warn(`⚠️  Add to the extension target in Xcode (as folder references): ${missing.map((entry) => `Resources/${entry}`).join(', ')}`);
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(`✗ ${error.message}`);
    process.exit(1);
  }
}
