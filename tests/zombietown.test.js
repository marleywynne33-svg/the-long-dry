// Zombies across the town (Milestone 5, F): how many and where they start, and the line between the
// zombies simulated in full (the 5 x 5 chunks round you) and the dormant ones further out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { createSim, stepSim, emptyInput, teleportPlayer } from '../src/systems/sim.js';
import { roomAt } from '../src/world/world.js';
import { isFree } from '../src/world/collision.js';
import { shareOut } from '../src/systems/spawntown.js';

const data = await loadData();
const make = (seed, extra = {}) => createSim(data, { seed, scenario: 'new_town', ...extra });
const near = (sim, z) => Math.hypot(z.x - sim.player.x, z.y - sim.player.y);
const indoors = (sim, z) => { const r = roomAt(sim.world, Math.floor(z.x), Math.floor(z.y), 0); return r >= 0 && !sim.world.rooms[r].outdoor; };

test('about 250 start: town centre 100, residential 90, outskirts 30, rural 30, each inside its district', () => {
  const sim = make('town1');
  assert.equal(sim.zombies.length, 250);
  const count = (id) => sim.zombies.filter((z) => z.district === id).length;
  assert.deepEqual(['centre', 'residential', 'outskirts', 'rural'].map(count), [100, 90, 30, 30]);
  const inRect = (z, r) => z.x >= r[0] && z.x < r[0] + r[2] && z.y >= r[1] && z.y < r[1] + r[3];
  for (const z of sim.zombies) {
    const d = sim.world.districts.find((q) => q.id === z.district);
    // Ring zombies (rural) may be anywhere on the map 25 to 45 m out; the rest are inside their district's rectangles.
    if (!d.rects.some((r) => inRect(z, r))) assert.equal(z.district, 'rural', `zombie ${z.id} in ${z.district} is outside its district`);
  }
});

test('?zombies=N keeps the proportions and the exact total', () => {
  for (const n of [0, 1, 10, 37, 125, 400]) assert.equal(make('n' + n, { zombies: n }).zombies.length, n, 'N = ' + n);
  assert.deepEqual(shareOut([{ zombies: 100 }, { zombies: 90 }, { zombies: 30 }, { zombies: 30 }], 125), [50, 45, 15, 15]);
  assert.equal(shareOut([{ zombies: 1 }, { zombies: 1 }, { zombies: 1 }], 10).reduce((a, b) => a + b, 0), 10);
});

test('none starts within 20 m or inside the Pryor house; six rural ones are 25 to 45 m out; some wait indoors (8 seeds)', () => {
  for (let s = 0; s < 8; s++) {
    const sim = make('start' + s), w = sim.world, pryor = w.buildings.find((b) => b.id === 'house');
    for (const z of sim.zombies) {
      assert.ok(near(sim, z) >= 20, `seed ${s}: zombie ${z.id} is ${near(sim, z).toFixed(1)} m away`);
      const r = roomAt(w, Math.floor(z.x), Math.floor(z.y), 0);
      assert.ok(!(r >= 0 && w.rooms[r].building === pryor.index), `seed ${s}: zombie in the Pryor house`);
      assert.ok(isFree(w, z.x, z.y, z.r, 0), `seed ${s}: zombie ${z.id} is inside something`);
    }
    const ring = sim.zombies.filter((z) => z.district === 'rural' && near(sim, z) >= 25 && near(sim, z) <= 45);
    assert.ok(ring.length >= 6, `seed ${s}: ${ring.length} rural zombies 25 to 45 m out`);
    const inside = sim.zombies.filter((z) => indoors(sim, z)).length;
    assert.ok(inside >= 40 && inside <= 110, `seed ${s}: ${inside} indoors`);
  }
});

test('the same seed gives the same crowd, and another seed another', () => {
  const key = (sim) => sim.zombies.map((z) => [z.id, z.x.toFixed(3), z.y.toFixed(3), z.district].join(':')).join('|');
  assert.equal(key(make('same')), key(make('same')));
  assert.notEqual(key(make('same')), key(make('other')));
});

test('almost everyone starts dormant; the ones inside the 5 x 5 chunks round you are simulated in full', () => {
  const sim = make('lod1');
  const cx = Math.floor(sim.player.x / 32), cy = Math.floor(sim.player.y / 32);
  const inside = (z) => Math.abs(Math.floor(z.x / 32) - cx) <= 2 && Math.abs(Math.floor(z.y / 32) - cy) <= 2;
  assert.ok(sim.zombies.filter((z) => z.dormant).length > 150);
  for (const z of sim.zombies) {
    if (inside(z)) assert.equal(z.dormant, false, `zombie ${z.id} inside the window is dormant`);
    if (z.dormant) assert.equal(inside(z), false, `dormant zombie ${z.id} is inside the window`);
  }
});

test('crossing the line loses, copies and buries nobody; dormant zombies only drift', () => {
  const sim = make('cross', { zombies: 250 });
  const ids = sim.zombies.map((z) => z.id).sort((a, b) => a - b);
  const before = new Map(sim.zombies.map((z) => [z.id, [z.x, z.y]]));
  let woke = 0, slept = 0;
  const route = [[60, 250], [100, 200], [150, 140], [190, 124], [240, 124], [200, 80], [150, 124], [100, 150], [64, 200], [64, 252]];
  const input = emptyInput();
  let prev = new Map(sim.zombies.map((z) => [z.id, z.dormant]));
  for (const [x, y] of route) {
    teleportPlayer(sim, x, y);
    for (let i = 0; i < 150; i++) {
      stepSim(sim, input, 1 / 30);
      if (i % 15 === 0) {
        assert.equal(sim.zombies.length, 250);
        assert.deepEqual(sim.zombies.map((z) => z.id).sort((a, b) => a - b), ids, 'same zombies, none copied or lost');
        for (const z of sim.zombies) {
          if (z.state === 'dead') continue;
          assert.ok(isFree(sim.world, z.x, z.y, z.r * 0.6, 0), `zombie ${z.id} at ${z.x.toFixed(2)},${z.y.toFixed(2)} is inside a wall`);
          assert.ok(Number.isFinite(z.x) && Number.isFinite(z.y));
          if (prev.get(z.id) && !z.dormant) woke++;
          if (!prev.get(z.id) && z.dormant) slept++;
          prev.set(z.id, z.dormant);
        }
      }
    }
  }
  assert.ok(woke > 20 && slept > 20, `zombies changed tier both ways (${woke} woke, ${slept} slept)`);
  // A zombie that stayed dormant the whole time has not gone far from where it began.
  for (const z of sim.zombies) { const [x0, y0] = before.get(z.id); if (z.dormant && Math.hypot(z.x - x0, z.y - y0) > 200) assert.fail('dormant zombie travelled'); }
});

test('a dormant zombie moves at most the drift distance per step and never through a wall', () => {
  const sim = make('drift', { zombies: 250 });
  const L = data.files.zombies.lod;
  const input = emptyInput();
  const d = sim.zombies.filter((z) => z.dormant);
  assert.ok(d.length > 100);
  let moved = 0;
  for (let i = 0; i < 600; i++) {
    const was = d.map((z) => [z.x, z.y]);
    stepSim(sim, input, 1 / 30);
    d.forEach((z, k) => {
      if (!z.dormant) return;
      const step = Math.hypot(z.x - was[k][0], z.y - was[k][1]);
      assert.ok(step <= L.driftMetres + 0.01, `zombie ${z.id} moved ${step}`);
      if (step > 0) moved++;
    });
  }
  assert.ok(moved > 200, moved + ' drift steps in 600 steps');
  for (const z of d) assert.ok(isFree(sim.world, z.x, z.y, z.r * 0.6, 0));
});
