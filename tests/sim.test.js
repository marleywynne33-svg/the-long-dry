import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { createSim, stepSim, emptyInput, applyScenario } from '../src/systems/sim.js';
import { createRng, nextFloat, getState } from '../src/core/random.js';
import { isFree } from '../src/world/collision.js';
import { formatClock } from '../src/core/time.js';

const data = await loadData();

function script(seed, steps) {
  const r = createRng(seed);
  const out = [];
  let cur = emptyInput();
  for (let i = 0; i < steps; i++) {
    if (i % 20 === 0) cur = { moveX: Math.round(nextFloat(r) * 2 - 1), moveY: Math.round(nextFloat(r) * 2 - 1), run: nextFloat(r) < 0.3, aim: { x: 40 + nextFloat(r) * 50, y: 40 + nextFloat(r) * 50 } };
    out.push({ ...cur, interactPressed: nextFloat(r) < 0.02, sneakPressed: nextFloat(r) < 0.005 });
  }
  return out;
}

function snapshot(sim) {
  const p = sim.player;
  return JSON.stringify({ x: p.x, y: p.y, f: p.facing, ph: p.phase, m: p.mode, t: sim.clock.minutes, d: sim.world.doors.map((d) => [d.open, d.swing, d.anim]), r: getState(sim.rng) });
}

test('the simulation runs under Node with no DOM', () => {
  assert.equal(typeof globalThis.document, 'undefined');
  assert.equal(typeof globalThis.window, 'undefined');
  const sim = createSim(data, { seed: 'node' });
  for (let i = 0; i < 300; i++) stepSim(sim, emptyInput(), 1 / 30);
  assert.equal(formatClock(sim.clock), '07:10');
});

test('same seed and same input give exactly the same result', () => {
  const inputs = script('drive', 2500);
  const a = createSim(data, { seed: 'same' }), b = createSim(data, { seed: 'same' });
  for (const inp of inputs) { stepSim(a, inp, 1 / 30); stepSim(b, inp, 1 / 30); }
  assert.equal(snapshot(a), snapshot(b));
  assert.ok(a.player.distance > 20, 'the player actually moved: ' + a.player.distance);
  assert.ok(isFree(a.world, a.player.x, a.player.y, a.player.r));
});

test('speeds and modes: walk 2.2, run 4.2, sneak 1.2 tiles per second; C toggles sneak', () => {
  const sim = createSim(data, { seed: 'speed', scenario: 'creek', zombies: 0 }); // the player's own pace, nobody in the way
  const measure = (inp) => {
    const x0 = sim.player.x, y0 = sim.player.y;
    for (let i = 0; i < 30; i++) stepSim(sim, inp, 1 / 30);
    return Math.hypot(sim.player.x - x0, sim.player.y - y0);
  };
  sim.player.x = sim.player.prevX = 40; sim.player.y = sim.player.prevY = 60;
  assert.ok(Math.abs(measure({ ...emptyInput(), moveX: 1 }) - 2.2) < 0.05);
  assert.equal(sim.player.mode, 'walk');
  assert.ok(Math.abs(measure({ ...emptyInput(), moveX: -1, run: true }) - 4.2) < 0.05);
  stepSim(sim, { ...emptyInput(), sneakPressed: true }, 1 / 30);
  assert.ok(Math.abs(measure({ ...emptyInput(), moveY: 1 }) - 1.2) < 0.05);
  assert.equal(sim.player.mode, 'sneak');
});

test('W moves up the screen (north-west in the world); D moves right (north-east)', () => {
  const sim = createSim(data, { seed: 'wasd', scenario: 'creek' });
  sim.player.x = sim.player.prevX = 40; sim.player.y = sim.player.prevY = 60;
  for (let i = 0; i < 10; i++) stepSim(sim, { ...emptyInput(), moveY: -1 }, 1 / 30);
  assert.ok(sim.player.x < 40 && sim.player.y < 60 && Math.abs((40 - sim.player.x) - (60 - sim.player.y)) < 1e-6);
  const x1 = sim.player.x, y1 = sim.player.y;
  for (let i = 0; i < 10; i++) stepSim(sim, { ...emptyInput(), moveX: 1 }, 1 / 30);
  assert.ok(sim.player.x > x1 && sim.player.y < y1);
});

test('footsteps report the surface underfoot', () => {
  const sim = createSim(data, { seed: 'steps', scenario: 'start' });
  const surfaces = new Set();
  sim.bus.on('footstep', (e) => surfaces.add(e.surface));
  for (let i = 0; i < 40; i++) stepSim(sim, { ...emptyInput(), moveY: -1 }, 1 / 30);
  assert.ok(surfaces.has('wood'), [...surfaces].join(','));
});

test('every scenario loads and leaves the player standing somewhere free', () => {
  for (const id of Object.keys(data.files.scenarios).filter((k) => !k.startsWith('_'))) {
    const sim = createSim(data, { seed: 's', scenario: id });
    assert.ok(isFree(sim.world, sim.player.x, sim.player.y, sim.player.r), id);
    const sc = data.files.scenarios[id];
    // A scenario with no `at` (Milestone 5) starts where its map says.
    const at = sc.at || [sim.world.start.x, sim.world.start.y];
    assert.ok(Math.hypot(sim.player.x - at[0], sim.player.y - at[1]) < 0.05, id + ' moved the player by more than 5 cm');
    if (sc.time) assert.equal(formatClock(sim.clock), sc.time.padStart(5, '0'));
  }
  assert.throws(() => createSim(data, { scenario: 'nope' }), /no scenario called "nope"/);
  const sim = createSim(data, { scenario: 'doors' });
  assert.ok(sim.world.doors.every((d) => d.open));
  void applyScenario;
});
