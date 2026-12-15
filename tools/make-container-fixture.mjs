/**
 * Writes tests/fixtures/containers_v2.json: every container of the town as it was in version 0.5.0 (id, kind, type, position)
 * and a fingerprint of its doors and windows. A test checks that later versions keep every one of them where it was, so a
 * 0.5.0 save (which names containers and doors by number) still lands on the same things. Run ONCE, from 0.5.0; never again.
 * Usage: node tools/make-container-fixture.mjs
 */
import { writeFileSync } from 'node:fs';
import { loadData } from '../tests/helpers.js';
import { createSim } from '../src/systems/sim.js';

const data = await loadData();
const SEEDS = ['legacy', 'fixture', 'carrow-creek', 'play5'];
const out = { _about: 'Containers (per seed), doors and windows of the town in version 0.5.0 (see tools/make-container-fixture.mjs).', seeds: {} };
for (const seed of SEEDS) {
  const sim = createSim(data, { seed, scenario: 'new_town', zombies: 0 });
  out.seeds[seed] = [...sim.containers.values()].filter((c) => c.id.startsWith('f:') || c.id.startsWith('p:')).map((c) => [c.id, c.kind, c.furnType, +c.x.toFixed(2), +c.y.toFixed(2)]);
  const w = sim.world;
  out.doors = w.doors.map((d) => [d.x, d.y, d.side, d.name, d.kind]);
  out.windows = w.windows.map((x) => [x.x, x.y, x.side]);
}
writeFileSync('tests/fixtures/containers_v2.json', JSON.stringify(out) + '\n');
console.log('wrote', SEEDS.map((s) => s + ':' + out.seeds[s].length).join(' '), out.doors.length + ' doors,', out.windows.length + ' windows');
