// Writes data/version.json (version, milestone, commit time) for the main menu.
// Run by the git pre-commit hook (see tools/install-hooks.mjs), or by hand: node tools/stamp-version.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const out = {
  version: pkg.version,
  milestone: pkg.milestone ?? 1,
  milestoneName: pkg.milestoneName ?? '',
  updated: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
};
writeFileSync(join(root, 'data', 'version.json'), JSON.stringify(out, null, 2) + '\n');
console.log('version.json:', out.version, out.updated);
