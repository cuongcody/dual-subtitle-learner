import fs from 'node:fs';
import path from 'node:path';

/** The folders every package needs, next to its manifest.json. */
export const RUNTIME_ENTRIES = ['icons', 'shared', 'background', 'content', 'popup', 'vendor'];

export function copyRecursive(src, dest) {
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
