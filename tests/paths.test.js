// Getting around: A* routes through doors and round furniture, no corner cutting, crowds that settle
// without overlapping, and zombies that do not stick on corners or door frames.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { createSim, stepSim, emptyInput } from '../src/systems/sim.js';
import { findPath, edgeBarrier } from '../src/ai/path.js';
import { clearLine } from '../src/ai/navigate.js';
import { separate } from '../src/ai/crowd.js';
import { addZombie } from '../src/systems/spawn.js';
import { setDoorOpen } from '../src/world/doors.js';
import { isFree } from '../src/world/collision.js';

const data = await loadData();
const pc = data.files.zombies.path;
const fresh = () => createSim(data, { seed: 'paths', zombies: 0 });

/** Check a route: every step between neighbouring free tiles, diagonals never round a blocked corner. */
function checkRoute(w, route, sx, sy) {
  let px = Math.floor(sx), py = Math.floor(sy);
  for (const wp of route) {
    const tx = Math.floor(wp.x), ty = Math.floor(wp.y);
    const dx = tx - px, dy = ty - py;
    assert.ok(Math.abs(dx) <= 1 && Math.abs(dy) <= 1, 'steps to a neighbour');
    if (dx && dy) {
      assert.equal(w.nav.blocked[py * w.width + tx], 0, 'corner tile free');
      assert.equal(w.nav.blocked[ty * w.width + px], 0, 'corner tile free');
      const sideA = dx > 0 ? ['W', px + 1, py] : ['W', px, py];
      const sideB = dy > 0 ? ['N', px, py + 1] : ['N', px, py];
      assert.equal(edgeBarrier(w, ...sideA), null, 'no edge on the corner');
      assert.equal(edgeBarrier(w, ...sideB), null, 'no edge on the corner');
    }
    px = tx; py = ty;
  }
}

test('a route from the yard into the house goes through the front door when it is open', () => {
  const sim = fresh(), w = sim.world;
  const door = w.doors.find((d) => d.name === 'Front door');
  setDoorOpen(w, door, true, -1);
  const route = findPath(w, w.nav, 63.5, 68.5, 61.5, 58.5, { bash: false }, pc);
  assert.ok(route, 'there is a way in');
  checkRoute(w, route, 63.5, 68.5);
  assert.ok(route.some((p) => Math.floor(p.x) === 63 && Math.floor(p.y) === 62), 'passes the hallway just inside the front door');
  assert.ok(route.every((p) => !p.barrier), 'nothing to break');
});

test('with every door shut: no way in for a wanderer; a chaser plans to break a door or window', () => {
  const sim = fresh(), w = sim.world;
  for (const d of w.doors) setDoorOpen(w, d, false, d.swing);
  assert.equal(findPath(w, w.nav, 63.5, 68.5, 61.5, 58.5, { bash: false }, pc), null);
  const route = findPath(w, w.nav, 63.5, 68.5, 61.5, 58.5, { bash: true }, pc);
  assert.ok(route);
  const b = route.filter((p) => p.barrier);
  assert.equal(b.length, 1, 'one thing to break');
  const thing = edgeBarrier(w, b[0].barrier.side, b[0].barrier.ex, b[0].barrier.ey);
  assert.ok(thing && (thing.kind === 'door' || thing.maxHp === 30));
});

test('routes go round furniture and never cut a corner, anywhere in the house', () => {
  const sim = fresh(), w = sim.world;
  for (const d of w.doors) setDoorOpen(w, d, true, 1);
  const spots = [];
  for (let y = 53; y < 63; y++) for (let x = 57; x < 70; x++) if (!w.nav.blocked[y * w.width + x]) spots.push([x + 0.5, y + 0.5]);
  let checked = 0;
  for (let i = 0; i < spots.length; i += 3) {
    for (let j = spots.length - 1; j > i; j -= 7) {
      const r = findPath(w, w.nav, spots[i][0], spots[i][1], spots[j][0], spots[j][1], { bash: false }, pc);
      if (!r) continue;
      checkRoute(w, r, spots[i][0], spots[i][1]);
      for (const p of r) assert.equal(w.nav.blocked[Math.floor(p.y) * w.width + Math.floor(p.x)], 0, 'never on furniture');
      checked++;
    }
  }
  assert.ok(checked > 40, 'checked ' + checked + ' routes');
});

test('a straight line is clear only when a body fits all the way', () => {
  const sim = fresh(), w = sim.world;
  // A gum tree in the open: a line 0.8 m to one side is clear of everything.
  const gum = w.props.find((p) => p.type === 'gum_tree' && clearLine(w, p.x - 3, p.y - 0.8, p.x + 3, p.y - 0.8, 0.3));
  assert.ok(gum, 'a gum tree in the open');
  assert.equal(clearLine(w, gum.x - 3, gum.y, gum.x + 3, gum.y, 0.3), false, 'through the trunk');
  assert.equal(clearLine(w, gum.x - 3, gum.y - 0.45, gum.x + 3, gum.y - 0.45, 0.3), false, 'brushing it (0.2 m trunk + 0.3 m body)');
  const tank = w.props.find((p) => p.type === 'water_tank');
  assert.equal(clearLine(w, tank.x - 3, tank.y, tank.x + 3, tank.y, 0.3), false, 'through the tank');
  const door = w.doors.find((d) => d.name === 'Front door');
  assert.equal(clearLine(w, door.x + 0.5, door.y - 1, door.x + 0.5, door.y + 1, 0.3), false, 'through a closed door');
});

test('a crowd squeezed onto one spot settles with nobody overlapping, and nobody inside a wall', () => {
  const sim = fresh();
  const p = sim.player;
  p.x = p.prevX = 5; p.y = p.prevY = 5;
  const zs = [];
  for (let i = 0; i < 24; i++) zs.push(addZombie(sim, 40 + (i % 5) * 0.05, 100 + Math.floor(i / 5) * 0.05, 0));
  for (const z of zs) { z.state = 'idle'; z.timer = 999; }
  for (let k = 0; k < 120; k++) separate(sim);
  let worst = 0;
  for (let i = 0; i < zs.length; i++) for (let j = i + 1; j < zs.length; j++) {
    const a = zs[i], b = zs[j];
    worst = Math.max(worst, a.r + b.r - Math.hypot(a.x - b.x, a.y - b.y));
  }
  assert.ok(worst < 0.02, 'deepest overlap ' + worst.toFixed(3) + ' m');
  for (const z of zs) assert.ok(isFree(sim.world, z.x, z.y, z.r - 0.01), 'not inside anything');
});

test('eight chasing the player through the yard never stack, and never get stuck on the gate posts', () => {
  const sim = createSim(data, { seed: 'paths', scenario: 'm2_horde8' });
  sim.god = true;
  const zs = sim.zombies;
  let worst = 0, still = 0;
  for (let k = 0; k < 30 * 12; k++) {
    // The player walks a loop through the front gate and back.
    const t = k / 30, inp = emptyInput();
    inp.moveY = t % 8 < 4 ? 1 : -1; inp.moveX = 0.2;
    stepSim(sim, inp, 1 / 30);
    for (let i = 0; i < zs.length; i++) for (let j = i + 1; j < zs.length; j++) {
      const a = zs[i], b = zs[j];
      if (a.state === 'dead' || b.state === 'dead') continue;
      worst = Math.max(worst, a.r + b.r - Math.hypot(a.x - b.x, a.y - b.y));
    }
  }
  for (const z of zs) if (z.gaveUp) still++;
  assert.ok(worst < 0.25, 'zombies overlap at most a little in a scrum: ' + worst.toFixed(2) + ' m');
  assert.equal(still, 0, 'none gave up stuck');
});

test('route searches per step are limited', () => {
  const sim = createSim(data, { seed: 'paths', zombies: 60 });
  let searches = 0;
  const orig = sim.world.nav;
  for (const z of sim.zombies) { z.state = 'investigate'; z.goal = { x: sim.player.x, y: sim.player.y }; z.goalKind = 'noise'; }
  for (let k = 0; k < 10; k++) {
    const before = sim.pathBudget;
    stepSim(sim, emptyInput(), 1 / 30);
    searches = Math.max(searches, pc.searchesPerStep - sim.pathBudget);
    assert.ok(sim.pathBudget >= 0, 'budget never goes below zero (was ' + before + ')');
  }
  assert.ok(searches <= pc.searchesPerStep);
  assert.equal(sim.world.nav, orig);
});
