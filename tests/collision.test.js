import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { buildWorld } from '../src/world/mapbuild.js';
import { createRng, nextFloat } from '../src/core/random.js';
import { moveCircle, isFree, findFreeSpot } from '../src/world/collision.js';
import { segmentBlocked } from '../src/world/lineofsight.js';
import { setDoorOpen } from '../src/world/doors.js';

const data = await loadData();
const R = 0.25;
const OPTS = { maxSubstep: 0.1, iterations: 4 };
const fresh = () => buildWorld(data, 'homestead', 7, createRng('c'));
const frontDoor = (w) => w.doors.find((d) => d.name === 'Front door');

function walk(w, p, dx, dy, steps, speed = 2.2) {
  const len = Math.hypot(dx, dy);
  for (let i = 0; i < steps; i++) moveCircle(w, p, dx / len * speed / 30, dy / len * speed / 30, R, 0, OPTS);
}

test('fuzz: random walkers never end inside anything and never pass through a wall', () => {
  const w = fresh();
  const rng = createRng('fuzz');
  let checked = 0;
  for (let walker = 0; walker < 24; walker++) {
    const spot = findFreeSpot(w, 50 + nextFloat(rng) * 30, 45 + nextFloat(rng) * 30, R);
    const p = { x: spot.x, y: spot.y };
    let dx = 0, dy = 0;
    for (let s = 0; s < 1500; s++) {
      if (s % 25 === 0) { const a = nextFloat(rng) * Math.PI * 2; dx = Math.cos(a); dy = Math.sin(a); }
      if (s % 200 === 0) for (const d of w.doors) if (nextFloat(rng) < 0.5 && isFree(w, p.x, p.y, R)) { setDoorOpen(w, d, !d.open, d.swing); if (!isFree(w, p.x, p.y, R)) setDoorOpen(w, d, !d.open, d.swing); }
      const speed = nextFloat(rng) < 0.3 ? 4.2 : 2.2;
      const ox = p.x, oy = p.y;
      moveCircle(w, p, dx * speed / 30, dy * speed / 30, R, 0, OPTS);
      assert.ok(isFree(w, p.x, p.y, R), 'inside something at ' + p.x + ',' + p.y);
      assert.ok(!segmentBlocked(w, ox, oy, p.x, p.y, 'move'), 'crossed a wall between ' + [ox, oy] + ' and ' + [p.x, p.y]);
      checked++;
    }
  }
  assert.equal(checked, 24 * 1500);
});

test('walking into a wall stops short of it, at the body radius', () => {
  const w = fresh();
  const p = { x: 60.5, y: 61.5 }; // lounge
  walk(w, p, 0, 1, 120); // south toward the front wall at y = 63, window at x=60? (no: x=60 is the lounge's 4th tile)
  assert.ok(p.y < 63 - R - 0.05 + 1e-6 && p.y > 62.5, 'stopped at ' + p.y);
});

test('sliding: pushing diagonally into a wall still moves along it', () => {
  const w = fresh();
  const p = { x: 59.0, y: 59.0 }; // lounge, away from furniture? find a free spot
  const s = findFreeSpot(w, 60.6, 61.7, R); p.x = s.x; p.y = s.y;
  const startX = p.x;
  walk(w, p, 1, 1, 60); // into the south wall, sliding east until the hall wall
  assert.ok(p.x > startX + 0.3, 'slid from ' + startX + ' to ' + p.x);
});

test('closed front door blocks; open front door lets you through; closing it again blocks', () => {
  const w = fresh();
  const d = frontDoor(w);
  const p = { x: 63.5, y: 61.5 };
  walk(w, p, 0, 1, 90);
  assert.ok(p.y < 63, 'door closed: stayed inside at ' + p.y);
  setDoorOpen(w, d, true, 1);
  walk(w, p, 0, 1, 60);
  assert.ok(p.y > 64, 'door open: walked out to ' + p.y);
  setDoorOpen(w, d, false, 1);
  walk(w, p, 0, -1, 90);
  assert.ok(p.y > 63, 'door closed again: kept out at ' + p.y);
});

test('inner corners do not trap you', () => {
  const w = fresh();
  const p = { x: 61.5, y: 61.5 };
  const s = findFreeSpot(w, 61.6, 62.6, R); p.x = s.x; p.y = s.y; // south-east corner of the lounge
  walk(w, p, 1, 1, 60);
  const cx = p.x, cy = p.y;
  walk(w, p, -1, -1, 30);
  assert.ok(Math.hypot(p.x - cx, p.y - cy) > 1.5, 'moved away from the corner');
});

test('furniture, water, props and the map edge are solid', () => {
  const w = fresh();
  const fridge = w.furniture.find((f) => f.type === 'fridge');
  assert.ok(!isFree(w, (fridge.collide[0] + fridge.collide[2]) / 2, (fridge.collide[1] + fridge.collide[3]) / 2, R));
  assert.ok(!isFree(w, 38.5, 31.5, R), 'waterhole');
  const tank = w.props.find((p) => p.type === 'water_tank');
  assert.ok(!isFree(w, tank.x, tank.y, R));
  const p = { x: 1, y: 1 };
  walk(w, p, -1, -1, 60);
  assert.ok(p.x >= R - 1e-9 && p.y >= R - 1e-9);
});

test('findFreeSpot moves a body out of a wall to somewhere free', () => {
  const w = fresh();
  const s = findFreeSpot(w, 60.5, 63.0, R);
  assert.ok(s && isFree(w, s.x, s.y, R));
});
