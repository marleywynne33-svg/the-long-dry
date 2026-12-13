// Throwing a lure and the torch (Milestone 3, G).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { createSim, stepSim, emptyInput, teleportPlayer } from '../src/systems/sim.js';
import { throwLanding, lureItem } from '../src/systems/throw.js';
import { playerSightRange, zombieSightRange, torchBrightness, litTorch } from '../src/systems/torch.js';
import { zombieSeesPlayer } from '../src/ai/senses.js';
import { addZombie } from '../src/systems/spawn.js';
import { makeItem } from '../src/entities/items.js';
import { segmentBlocked } from '../src/world/lineofsight.js';

const data = await loadData();
const DT = 1 / 30;
const fresh = (scenario = 'yard', time) => {
  const sim = createSim(data, { seed: 'throw', zombies: 0, scenario });
  if (time !== undefined) sim.clock.minutes = time * 60;
  return sim;
};
function run(sim, seconds, extra = {}) { for (let i = 0; i < Math.round(seconds / DT); i++) stepSim(sim, { ...emptyInput(), ...extra }, DT); }
const give = (sim, id, o) => { const it = makeItem(sim, id, o); sim.player.inv.push(it); return it; };

test('a throw lands where aimed, but never past 12 m', () => {
  const sim = fresh();
  const p = sim.player;
  const near = throwLanding(sim, p.x + 6, p.y);
  assert.ok(Math.abs(near.x - (p.x + 6)) < 1e-6 && !near.blocked);
  const far = throwLanding(sim, p.x + 30, p.y + 30);
  assert.ok(Math.abs(Math.hypot(far.x - p.x, far.y - p.y) - 12) < 1e-6, 'held to 12 m');
});

test('walls stop a throw and it drops on your side; fences do not', () => {
  const sim = fresh('kitchen');
  const p = sim.player;
  // From the kitchen toward the yard to the north: the back wall is in the way.
  const land = throwLanding(sim, p.x, p.y - 10);
  assert.ok(land.blocked, 'the wall stops it');
  assert.ok(land.y > 52, 'it falls inside, on your side of the wall');
  assert.ok(!segmentBlocked(sim.world, p.x, p.y, land.x, land.y, 'sound', 0), 'nothing between you and where it fell');
  // In the front yard, over the front fence to the road.
  const yard = fresh('yard');
  teleportPlayer(yard, 60.5, 72);
  const over = throwLanding(yard, 60.5, 78);
  assert.ok(!over.blocked && over.y > 74, 'thrown over the fence');
});

test('G throws a bottle before a can; it costs 3 stamina, winds up 0.4 s, smashes with 14 m of noise and is gone', () => {
  const sim = fresh();
  const p = sim.player;
  give(sim, 'empty_can'); give(sim, 'empty_bottle');
  assert.equal(lureItem(sim).id, 'empty_bottle');
  const target = { x: p.x + 8, y: p.y };
  const landed = [];
  sim.bus.on('lureLanded', (e) => landed.push(e));
  const st = p.stamina;
  stepSim(sim, { ...emptyInput(), throwAt: target }, DT);
  assert.ok(Math.abs(st - p.stamina - 3) < 0.4, 'about 3 stamina (less the bit recovered in the same step)');
  assert.ok(p.throwing, 'winding up');
  run(sim, 0.35);
  assert.equal(sim.projectiles.length, 0, 'not yet let go');
  assert.ok(p.inv.some((i) => i.id === 'empty_bottle'), 'still in hand during the wind-up');
  run(sim, 0.1);
  assert.equal(sim.projectiles.length, 1, 'in the air');
  assert.ok(!p.inv.some((i) => i.id === 'empty_bottle'), 'out of your hands');
  run(sim, 1.2);
  assert.equal(landed.length, 1);
  assert.equal(landed[0].kind, 'bottle'); assert.equal(landed[0].radius, 14);
  const n = sim.noises.find((x) => x.kind === 'bottleSmash');
  assert.ok(n && Math.hypot(n.x - target.x, n.y - target.y) < 0.2 && n.radius === 14, 'the noise is where it landed, 14 m');
  assert.ok(!sim.items.some((i) => i.id === 'empty_bottle'), 'smashed: gone');
  // Then the can: 10 m of noise, and it lies where it fell to be picked up again.
  run(sim, 0.4);
  stepSim(sim, { ...emptyInput(), throwAt: { x: p.x, y: p.y + 6 } }, DT);
  run(sim, 1.5);
  const can = sim.items.find((i) => i.id === 'empty_can');
  assert.ok(can && Math.hypot(can.x - p.x, can.y - (p.y + 6)) < 0.3, 'the can lies where it landed');
  assert.ok(sim.noises.some((x) => x.kind === 'canClatter' && x.radius === 10));
});

test('the landing draws zombies that hear it, without giving you away', () => {
  const sim = fresh();
  const p = sim.player;
  give(sim, 'empty_bottle');
  // A zombie facing away, 9 m off; the bottle lands 6 m beyond it.
  const z = addZombie(sim, p.x + 9, p.y, 0);
  z.state = 'idle'; z.timer = 99;
  stepSim(sim, { ...emptyInput(), throwAt: { x: p.x + 12, y: p.y + 4 } }, DT);
  run(sim, 1.6);
  assert.equal(z.state, 'investigate');
  assert.ok(Math.hypot(z.goal.x - (p.x + 12), z.goal.y - (p.y + 4)) < 3, 'it goes to the landing spot, not to you');
  assert.ok(z.detection < 0.2, 'and has not noticed you');
});

test('nothing to throw says so', () => {
  const sim = fresh();
  const lines = [];
  sim.bus.on('message', (m) => lines.push(m.text));
  stepSim(sim, { ...emptyInput(), throwAt: { x: sim.player.x + 5, y: sim.player.y } }, DT);
  assert.equal(sim.player.throwing, undefined);
  assert.ok(lines.includes(data.files.text.inventory.why.nothingToThrow));
});

test('torch: works in the off hand or on the belt; at night you see 14 m instead of 6, they see you from 14 instead of 8', () => {
  const sim = fresh('yard', 23);
  const t = give(sim, 'torch');
  assert.ok(Math.abs(playerSightRange(sim) - 6) < 0.01);
  assert.ok(Math.abs(zombieSightRange(sim) - 8) < 0.01);
  stepSim(sim, { ...emptyInput(), torchPressed: true }, DT);
  assert.ok(!t.lit, 'not while it is just carried');
  t.slot = 'belt';
  stepSim(sim, { ...emptyInput(), torchPressed: true }, DT);
  assert.ok(t.lit);
  assert.equal(playerSightRange(sim), 14);
  assert.equal(zombieSightRange(sim), 14);
  // A zombie 11 m away looking straight at you: unseen in the dark, seen with the torch on.
  const p = sim.player;
  const z = addZombie(sim, p.x + 11, p.y, Math.PI);
  assert.equal(zombieSeesPlayer(sim, z), true, 'torch on: seen at 11 m');
  t.lit = false;
  assert.equal(zombieSeesPlayer(sim, z), false, 'torch off: not seen at 11 m');
  // By day it changes nothing.
  const day = fresh('yard', 12);
  const dt = give(day, 'torch'); dt.slot = 'off'; dt.lit = true;
  assert.equal(playerSightRange(day), data.files.player.sight.dayRange);
});

test('torch battery: 360 s full, flickers below 10%, goes out when flat, batteries refill it', () => {
  const sim = fresh('yard', 23);
  const t = give(sim, 'torch'); t.slot = 'off'; t.lit = true;
  assert.equal(t.charge, 360);
  run(sim, 30);
  assert.ok(Math.abs(t.charge - 330) < 0.2, 'drains one second a second');
  assert.equal(torchBrightness(sim, 1.234), 1, 'steady above 10%');
  t.charge = 30;
  const levels = new Set();
  for (let k = 0; k < 400; k++) levels.add(Math.round(torchBrightness(sim, k * 0.037) * 20));
  assert.ok(levels.size > 3 && !levels.has(20), 'flickers, never full brightness, below 10%');
  run(sim, 31);
  assert.equal(t.lit, false); assert.equal(t.charge, 0);
  assert.equal(litTorch(sim), null);
  give(sim, 'batteries');
  stepSim(sim, { ...emptyInput(), commands: [{ do: 'refill', uid: t.uid }] }, DT);
  run(sim, 2.1);
  assert.equal(t.charge, 360, 'fresh batteries');
  assert.ok(!sim.player.inv.some((i) => i.id === 'batteries'), 'used up');
});
