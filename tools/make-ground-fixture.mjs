/**
 * Milestone 6B: record the ground floor of every building template as it was in 0.6.0 (everything but the roofs), so a test can
 * prove that adding upper floors and stairs moved nothing downstairs. Run once, on 0.6.0 data: node tools/make-ground-fixture.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(readFileSync(path.join(ROOT, 'data/manifest.json'), 'utf8'));
const out = {};
for (const p of manifest.buildings) {
  const t = JSON.parse(readFileSync(path.join(ROOT, p), 'utf8'));
  const { roofs, upper, stairs, _about, ...ground } = t;
  out[t.id] = ground;
}
writeFileSync(path.join(ROOT, 'tests/fixtures/ground_v060.json'), JSON.stringify({ _about: 'Ground floors of every building template in 0.6.0 (tools/make-ground-fixture.mjs). Never regenerate: it is the record of what 0.6.0 saves were made against.', buildings: out }) + '\n');
console.log(Object.keys(out).length + ' buildings recorded');
