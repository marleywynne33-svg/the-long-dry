// Keeping the browser's copy up to date (src/ui/fresh.js) and the build stamp itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './helpers.js';
import { ensureFresh } from '../src/ui/fresh.js';
import { BUILD } from '../src/core/build.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test('the code carries the same build stamp as data/version.json, which lists every game file', () => {
  const v = JSON.parse(readFileSync(join(ROOT, 'data/version.json'), 'utf8'));
  assert.equal(BUILD, v.updated, 'run node tools/stamp-version.mjs (the pre-commit hook does)');
  assert.ok(v.files.includes('src/main.js') && v.files.includes('src/ui/style.css') && v.files.includes('data/zombies.json'));
  for (const f of v.files) assert.ok(readFileSync(join(ROOT, f)), f);
});

test('matching build: nothing happens', async () => {
  let reloads = 0;
  assert.equal(await ensureFresh({ updated: 'A', files: ['x.js'] }, 'A', memory(), () => reloads++, async () => {}), true);
  assert.equal(reloads, 0);
});

test('old code with a new version file: every file is fetched past the cache, then one reload', async () => {
  const fetched = [];
  let reloads = 0;
  const store = memory();
  ensureFresh({ updated: 'B', files: ['src/main.js', 'data/zombies.json'] }, 'A', store, () => reloads++, async (u, i) => { fetched.push([u, i.cache]); });
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(fetched, [['src/main.js', 'reload'], ['data/zombies.json', 'reload']]);
  assert.equal(reloads, 1);
  // Still old after the reload (say the server itself is behind): carry on, no reload loop.
  assert.equal(await ensureFresh({ updated: 'B', files: [] }, 'A', store, () => reloads++, async () => {}), false);
  assert.equal(reloads, 1);
});
