// Writes data/version.json (version, milestone, commit time, and the list of files the game loads)
// and src/core/build.js (the same commit time, inside the code). At start-up the game compares the
// two: if the browser handed it old code with a new version file, it refreshes those files and
// reloads once (src/ui/fresh.js). Run by the git pre-commit hook (see tools/install-hooks.mjs), or
// by hand: node tools/stamp-version.mjs
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
const files = [...walk(join(root, 'src')), ...walk(join(root, 'data'))]
  .map((p) => relative(root, p).split('\\').join('/'))
  .filter((p) => /\.(js|css|json)$/.test(p) && p !== 'data/version.json')
  .sort();
const updated = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
const out = { version: pkg.version, milestone: pkg.milestone ?? 1, milestoneName: pkg.milestoneName ?? '', updated, files };
writeFileSync(join(root, 'data', 'version.json'), JSON.stringify(out, null, 2) + '\n');
writeFileSync(join(root, 'src', 'core', 'build.js'), [
  '/**',
  ' * When this code was committed. Written by tools/stamp-version.mjs on every commit and compared',
  ' * with data/version.json at start-up, so a browser still holding older code can notice.',
  ' */',
  "export const BUILD = '" + updated + "';",
  '',
].join('\n'));
console.log('version.json:', out.version, out.updated, files.length + ' files');
