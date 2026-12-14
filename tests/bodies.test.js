// Fallen bodies lie on clear floor: never across furniture, props, walls or fences (Milestone 3, A).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { createSim } from '../src/systems/sim.js';
import { addZombie } from '../src/systems/spawn.js';
import { zombieView } from '../src/render/actors.js';
import { isFree } from '../src/world/collision.js';
import { segmentBlocked } from '../src/world/lineofsight.js';

test('bodies in and around the house never lie across furniture or walls', async () => {
  const data = await loadData();
  const sim = createSim(data, { seed: 'bodies', zombies: 0 });
  const w = sim.world;
  let checked = 0, curled = 0;
  for (let y = 50.25; y < 66; y += 0.5) {
    for (let x = 54.25; x < 78; x += 0.5) {
      if (!isFree(w, x, y, 0.3)) continue;
      for (const facing of [0, Math.PI / 2, Math.PI, -Math.PI / 2, 2.4]) {
        const z = addZombie(sim, x, y, facing);
        z.state = 'dead'; z.diedAt = sim.time - 5;
        const v = {};
        zombieView(v, z, sim, 1, 0, 0);
        sim.zombies.pop();
        const len = v.lieLen;
        assert.ok(len > 0.5, 'body has a length');
        const hx = x - Math.cos(v.facing) * len, hy = y - Math.sin(v.facing) * len;
        if (v.curl) { curled++; continue; }
        assert.ok(!segmentBlocked(w, x, y, hx, hy, 'move', 0), `body at ${x},${y} crosses a wall`);
        // Every point along the body is open floor (a thin body: 0.12 m).
        for (let k = 0; k <= 8; k++) {
          const px = x + (hx - x) * (k / 8), py = y + (hy - y) * (k / 8);
          assert.ok(isFree(w, px, py, 0.12), `body at ${x},${y} facing ${facing} lies over something at ${px.toFixed(2)},${py.toFixed(2)}`);
        }
        checked++;
      }
    }
  }
  assert.ok(checked > 1000, `checked ${checked} bodies`);
  assert.ok(curled < checked * 0.15, `few curl up (${curled})`);
});

test('a body squeezed between furniture curls up short instead of lying across it', async () => {
  const data = await loadData();
  const sim = createSim(data, { seed: 'bodies', zombies: 0 });
  const w = sim.world;
  // Find a tight spot: standing room, but no 1.7 m line of open floor in any direction.
  let found = null;
  for (let y = 52.1; y < 63 && !found; y += 0.2) {
    for (let x = 56.1; x < 70 && !found; x += 0.2) {
      if (!isFree(w, x, y, 0.3)) continue;
      let open = false;
      for (let k = 0; k < 16 && !open; k++) {
        const a = (k / 16) * Math.PI * 2;
        let ok = true;
        for (let s = 1; s <= 8; s++) if (!isFree(w, x - Math.cos(a) * 1.7 * s / 8, y - Math.sin(a) * 1.7 * s / 8, 0.12)) { ok = false; break; }
        if (ok && !segmentBlocked(w, x, y, x - Math.cos(a) * 1.7, y - Math.sin(a) * 1.7, 'move', 0)) open = true;
      }
      if (!open) found = [x, y];
    }
  }
  assert.ok(found, 'the house has at least one tight spot');
  const z = addZombie(sim, found[0], found[1], 0);
  z.state = 'dead'; z.diedAt = sim.time - 5;
  const v = {};
  zombieView(v, z, sim, 1, 0, 0);
  assert.equal(v.curl, true);
  assert.ok(v.lieLen < 1.2);
});
