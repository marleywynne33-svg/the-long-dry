// Zombie and player senses: detection timing, multipliers, sight through the world, noise muffling.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { createSim, stepSim, emptyInput, teleportPlayer } from '../src/systems/sim.js';
import { detectionRate, updateDetection, lineOfSight, playerMultiplier, behindCover } from '../src/ai/senses.js';
import { muffledRadius, emitNoise } from '../src/systems/noise.js';
import { addZombie } from '../src/systems/spawn.js';
import { setDoorOpen } from '../src/world/doors.js';
import { FEATURE, edgeIndexN, edgeIndexW } from '../src/world/world.js';
import { playerSees } from '../src/systems/vision.js';

const data = await loadData();
const det = data.files.zombies.detection;
const noon = (sim) => { sim.clock.minutes = 12 * 60; };
const fresh = (zombies = 0) => { const s = createSim(data, { seed: 'senses', zombies }); noon(s); return s; };

/** An open stretch of ground: a spot with a clear line 16 m east and nothing in the way. */
function openGround(sim) {
  for (let y = 20; y < 110; y += 3) {
    for (let x = 10; x < 100; x += 3) {
      if (!teleportPlayer(sim, x, y)) continue;
      const p = sim.player;
      if (Math.abs(p.x - x) > 0.01 || Math.abs(p.y - y) > 0.01) continue;
      if (lineOfSight(sim.world, x, y, x + 16, y) && lineOfSight(sim.world, x, y + 0.4, x + 16, y + 0.4)) return { x, y };
    }
  }
  throw new Error('no open ground on the map');
}

/** Seconds of being watched (player standing still at distance d) until the meter reaches `until`. */
function timeToDetect(sim, d, until, mode = null) {
  const g = openGround(sim);
  const z = addZombie(sim, g.x + d, g.y, Math.PI);
  sim.player.moving = false;
  if (mode) sim.player.mode = mode;
  let t = 0;
  while (z.detection < until && t < 20) { updateDetection(sim, z, 1 / 30); t += 1 / 30; }
  return t;
}

test('detection rate formula: 0.2 s to fill at 2 m, 2.5 s at 14 m by day (walking pace)', () => {
  assert.ok(Math.abs(1 / detectionRate(2, 14, 1, det) - 0.2) < 1e-9);
  assert.ok(Math.abs(1 / detectionRate(14, 14, 1, det) - 2.5) < 1e-9);
  assert.ok(Math.abs(1 / detectionRate(1, 14, 1, det) - 0.2) < 1e-9, 'never closer than 2 m in the formula');
  assert.ok(detectionRate(8, 14, 1, det) < detectionRate(5, 14, 1, det), 'further is slower');
});

test('detection timing in the world at 2 m and 14 m with the player standing still (x0.7)', () => {
  const near = timeToDetect(fresh(), 2, 1);
  assert.ok(Math.abs(near - 0.2 / 0.7) < 0.06, 'at 2 m: ' + near.toFixed(2) + ' s');
  const far = timeToDetect(fresh(), 13.9, 1);
  assert.ok(far > 3.0 && far < 3.7, 'at 14 m: ' + far.toFixed(2) + ' s (about 2.5 / 0.7)');
  // Beyond 14 m by day it never fills.
  const sim = fresh();
  assert.equal(timeToDetect(sim, 15, 0.01) >= 19.9, true);
});

test('sneaking halves detection, and sneaking just behind saltbush halves it again', () => {
  const sim = fresh();
  openGround(sim);
  const p = sim.player, m = det.multipliers;
  const z = addZombie(sim, p.x + 6, p.y, Math.PI);
  p.moving = true; p.mode = 'walk';
  assert.equal(playerMultiplier(sim, z), m.walk);
  p.mode = 'run'; assert.equal(playerMultiplier(sim, z), m.run);
  p.moving = false; p.mode = 'walk'; assert.equal(playerMultiplier(sim, z), m.still);
  p.mode = 'sneak'; p.moving = true;
  sim.world.cover = [];
  assert.equal(playerMultiplier(sim, z), m.sneak);
  // A bush right beside the player, between them and the zombie.
  sim.world.cover = [{ x: p.x + 0.6, y: p.y, r: 0.34 }];
  assert.equal(behindCover(sim, z.x, z.y), true);
  assert.equal(playerMultiplier(sim, z), m.sneak * det.sneakCover);
  // The same bush on the far side gives no cover.
  sim.world.cover = [{ x: p.x - 0.6, y: p.y, r: 0.34 }];
  assert.equal(playerMultiplier(sim, z), m.sneak);
});

test('unseen, the meter falls; touching sets it to 1 at once', () => {
  const sim = fresh();
  openGround(sim);
  const p = sim.player;
  const z = addZombie(sim, p.x + 0.3 + p.r + 0.02, p.y, 0); // facing away, but touching
  updateDetection(sim, z, 1 / 30);
  assert.equal(z.detection, 1);
  z.x += 10; z.prevX = z.x; z.facing = 0; // now facing away and far
  z.detection = 0.7;
  updateDetection(sim, z, 1);
  assert.ok(Math.abs(z.detection - (0.7 - det.decayPerSecond)) < 1e-9);
});

/** Find an edge of the house by feature: windows, plain walls, the front door. */
function houseEdge(sim, feature) {
  const w = sim.world, L = w.levels[0];
  for (let y = 52; y < 66; y++) for (let x = 56; x < 71; x++) {
    const i = edgeIndexN(w, x, y);
    if (L.edgeN[i] && L.featN[i] === feature && w.wallTypes[L.edgeN[i]].kind === 'wall') return { side: 'N', x, y };
  }
  for (let y = 52; y < 66; y++) for (let x = 56; x < 71; x++) {
    const i = edgeIndexW(w, x, y);
    if (L.edgeW[i] && L.featW[i] === feature && w.wallTypes[L.edgeW[i]].kind === 'wall') return { side: 'W', x, y };
  }
  throw new Error('no such edge');
}

const across = (e, d) => e.side === 'N' ? [e.x + 0.5, e.y - d, e.x + 0.5, e.y + d] : [e.x - d, e.y + 0.5, e.x + d, e.y + 0.5];

test('sight: walls and closed doors block; windows and open doors do not; the tank and trunks block', () => {
  const sim = fresh();
  const w = sim.world;
  const win = houseEdge(sim, FEATURE.window);
  assert.equal(lineOfSight(w, ...across(win, 1.2)), true, 'through a window');
  const wall = houseEdge(sim, FEATURE.none);
  assert.equal(lineOfSight(w, ...across(wall, 1.2)), false, 'through a wall');
  const door = w.doors.find((d) => d.name === 'Front door');
  const seg = [door.x + 0.5, door.y - 1.2, door.x + 0.5, door.y + 1.2];
  assert.equal(lineOfSight(w, ...seg), false, 'closed door');
  setDoorOpen(w, door, true, 1);
  assert.equal(lineOfSight(w, ...seg), true, 'open door');
  const tank = w.props.find((p) => p.type === 'water_tank');
  assert.equal(lineOfSight(w, tank.x - 3, tank.y, tank.x + 3, tank.y), false, 'the tank');
  const gum = w.props.find((p) => p.type === 'gum_tree');
  assert.equal(lineOfSight(w, gum.x - 2, gum.y, gum.x + 2, gum.y), false, 'a gum trunk');
  // Fences do not block sight.
  const gate = w.doors.find((d) => d.kind === 'gate');
  assert.equal(lineOfSight(w, gate.x + 1.5, gate.y - 1.2, gate.x + 1.5, gate.y + 1.2), true, 'over a fence');
});

test('the player sees in a 120 degree cone, 20 m by day and 6 m at night, plus 2 m all round', () => {
  const sim = fresh();
  const g = openGround(sim);
  const p = sim.player;
  p.facing = 0;
  assert.equal(playerSees(sim, g.x + 15, g.y), true, 'ahead, 15 m');
  assert.equal(playerSees(sim, g.x - 5, g.y), false, 'behind, 5 m');
  assert.equal(playerSees(sim, g.x - 1.5, g.y), true, 'behind, within 2 m');
  sim.clock.minutes = 23 * 60;
  assert.equal(playerSees(sim, g.x + 7, g.y), false, 'ahead, 7 m at night');
  assert.equal(playerSees(sim, g.x + 5, g.y), true, 'ahead, 5 m at night');
});

test('noise: each wall or closed door between cuts the radius to 60%', () => {
  const sim = fresh();
  const w = sim.world;
  const door = w.doors.find((d) => d.name === 'Front door');
  const f = data.files.noise.wallFactor;
  const [x0, y0, x1, y1] = [door.x + 0.5, door.y - 1, door.x + 0.5, door.y + 1];
  assert.ok(Math.abs(muffledRadius(w, x0, y0, x1, y1, 10, f) - 6) < 1e-9, 'closed door: 10 -> 6');
  setDoorOpen(w, door, true, 1);
  assert.equal(muffledRadius(w, x0, y0, x1, y1, 10, f), 10, 'open door: no change');
  const wall = houseEdge(sim, FEATURE.none);
  assert.ok(Math.abs(muffledRadius(w, ...across(wall, 1), 10, f) - 6) < 1e-9, 'one wall');
  // Across the whole house (18 m, outside and inside walls) a 25 m shout no longer reaches.
  // Counting stops as soon as the noise falls short, so the result is just below the distance.
  const through = muffledRadius(w, 54, 58, 72, 58, 25, f);
  assert.ok(through < 18, 'through the house: ' + through.toFixed(2));
  assert.equal(muffledRadius(w, 54, 58, 72, 58, 100, f), 100 * f ** 4, 'counted in full when loud enough');
});

test('a zombie hears a noise in range and goes to look; a louder newer one replaces a quieter one', () => {
  const sim = fresh();
  const g = openGround(sim);
  sim.player.x = sim.player.prevX = g.x - 30; // far away, out of sight
  const z = addZombie(sim, g.x, g.y, 0);
  assert.equal(emitNoise(sim, g.x + 4, g.y + 1, 5, 'walkStep'), 1);
  assert.equal(z.state, 'investigate');
  assert.deepEqual([z.goal.x, z.goal.y], [g.x + 4, g.y + 1]);
  emitNoise(sim, g.x - 2, g.y, 2.5, 'sneakStep');
  assert.deepEqual([z.goal.x, z.goal.y], [g.x + 4, g.y + 1], 'quieter noise ignored');
  emitNoise(sim, g.x + 1, g.y - 3, 12, 'alertCry');
  assert.deepEqual([z.goal.x, z.goal.y], [g.x + 1, g.y - 3], 'louder noise wins');
  assert.equal(emitNoise(sim, g.x + 30, g.y, 5, 'walkStep'), 0, 'out of range');
});

test('a chasing zombie that can see the player ignores noise', () => {
  const sim = fresh();
  const g = openGround(sim);
  const z = addZombie(sim, g.x + 5, g.y, Math.PI);
  z.state = 'chase'; z.detection = 1; z.seesPlayer = true;
  emitNoise(sim, g.x + 5, g.y + 3, 25, 'shout');
  assert.equal(z.state, 'chase');
});

test('the shout (Q) is a 25 m noise with a short cooldown', () => {
  const sim = fresh();
  const heard = [];
  sim.bus.on('noise', (e) => heard.push(e));
  const inp = emptyInput(); inp.shoutPressed = true;
  stepSim(sim, inp, 1 / 30);
  stepSim(sim, inp, 1 / 30);
  const shouts = heard.filter((e) => e.kind === 'shout');
  assert.equal(shouts.length, 1);
  assert.equal(shouts[0].radius, 25);
});
