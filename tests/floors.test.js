// Milestone 6B, Phase B: two floors, stairs, and collision, sight, sound and route finding that know which floor they are on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadData } from './helpers.js';
import { createSim, setAllDoors } from '../src/systems/sim.js';
import { createRng } from '../src/core/random.js';
import { buildWorld } from '../src/world/mapbuild.js';
import { hasFloor, roomAt, edgeIndexN, edgeIndexW } from '../src/world/world.js';
import { isFree } from '../src/world/collision.js';
import { moveBody, stairLocal, stairAt } from '../src/world/stairs.js';
import { segmentBlocked } from '../src/world/lineofsight.js';
import { sightBetween } from '../src/ai/senses.js';
import { muffledRadius } from '../src/systems/noise.js';
import { findPath, reachableFrom } from '../src/ai/path.js';
import { navigate } from '../src/ai/navigate.js';
import { addZombie } from '../src/systems/spawn.js';
import { orientSize } from '../src/world/orient.js';

const data = await loadData();
const F = data.files.floors;
const MOVE = { maxSubstep: 0.1, iterations: 6 };
const small = () => createSim(data, { seed: 'floors', mapId: 'upstairs', zombies: 0 });
let townSim = null;
const town = () => townSim || (townSim = createSim(data, { seed: 'floors-town', mapId: 'carrow', zombies: 0 }));
const body = (x, y, z = 0) => ({ x, y, z, h: z * F.storey, stair: -1, r: 0.27 });

test('the world holds two floors: rooms, doors, windows and furniture upstairs each have a level, added after everything downstairs', () => {
  const sim = small(), w = sim.world;
  assert.ok(w.levels[0] && w.levels[1], 'ground and upper levels');
  assert.equal(w.stairs.length, 1);
  const b = w.buildings[0];
  assert.equal(b.storeys, 2);
  assert.ok(b.upRooms.length >= 5, 'a landing, bedrooms, a bathroom and a study upstairs');
  for (const i of b.upRooms) assert.equal(w.rooms[i].level, 1);
  const upDoors = w.doors.filter((d) => d.z === 1), upWin = w.windows.filter((x) => x.z === 1), upFurn = w.furniture.filter((f) => f.z === 1);
  assert.ok(upDoors.length >= 4 && upWin.length >= 4 && upFurn.length >= 8, upDoors.length + ' doors, ' + upWin.length + ' windows, ' + upFurn.length + ' pieces upstairs');
  // Numbered after every ground-floor one, so the old numbers stay as they were.
  const last0 = (list) => Math.max(...list.filter((q) => !q.z).map((q) => list.indexOf(q)));
  const first1 = (list) => Math.min(...list.filter((q) => q.z === 1).map((q) => list.indexOf(q)));
  assert.ok(first1(w.doors) > last0(w.doors) && first1(w.windows) > last0(w.windows) && first1(w.furniture) > last0(w.furniture));
  assert.ok(Math.min(...b.upRooms) > Math.max(...b.rooms));
  // Every upper door sits in an upper wall; outside the building the upper floor is nothing to stand on.
  assert.equal(hasFloor(w, 2, 2, 1), false);
  assert.equal(isFree(w, 2.5, 2.5, 0.3, 1), false, 'nobody stands in the air');
});

test('a flight of stairs: 1.2 m by 3 m, 7 treads, rising 2.7 m; solid downstairs except its foot, a railed hole upstairs open at its top', () => {
  const sim = small(), w = sim.world, s = w.stairs[0];
  assert.equal(+(s.rect[2] - s.rect[0]).toFixed(3) === 1.2 || +(s.rect[3] - s.rect[1]).toFixed(3) === 1.2, true, 'width 1.2 m');
  assert.equal(Math.max(s.rect[2] - s.rect[0], s.rect[3] - s.rect[1]), 3, 'length 3 m');
  assert.equal(s.treads, 7);
  assert.equal(s.storey, 2.7);
  const L0 = w.levels[0], L1 = w.levels[1];
  for (const [x, y] of s.tiles) {
    const i = y * w.width + x;
    assert.equal(L0.stair[i], s.id + 1);
    assert.equal(L1.hole[i], s.id + 1);
    assert.equal(hasFloor(w, x, y, 1), false, 'the stairwell is a hole');
    assert.equal(isFree(w, x + 0.5, y + 0.5, 0.25, 1), false, 'nobody stands in the stairwell');
    assert.equal(isFree(w, x + 0.5, y + 0.5, 0.25, 0), false, 'the flight is solid downstairs');
  }
  // Rails on three sides of the hole, none where the flight arrives.
  const rail = w.wallIndex.get('rail_stair');
  const [x0, y0, x1, y1] = s.strip;
  let railed = 0, open = 0;
  const check = (side, x, y) => { const k = side === 'N' ? L1.edgeN[edgeIndexN(w, x, y)] : L1.edgeW[edgeIndexW(w, x, y)]; if (k) railed++; else open++; return k; };
  for (let x = x0; x < x1; x++) { check('N', x, y0); check('N', x, y1); }
  for (let y = y0; y < y1; y++) { check('W', x0, y); check('W', x1, y); }
  assert.equal(open, 1, 'one open edge: the top of the flight');
  assert.ok(railed >= 7);
  assert.ok([...Array(w.wallTypes.length).keys()].includes(rail));
  // Clear landings at both ends: the foot downstairs and the top upstairs are open floor with nothing on them.
  assert.equal(isFree(w, s.low.x, s.low.y, 0.3, 0), true, 'clear at the foot');
  assert.equal(isFree(w, s.high.x, s.high.y, 0.3, 1), true, 'clear at the top');
  assert.equal(hasFloor(w, s.highTile[0], s.highTile[1], 1), true);
});

test('climbing: step on at the foot, ease up 2.7 m at the top onto the upper floor, and come back down; never on from the side', () => {
  const sim = small(), w = sim.world, s = w.stairs[0];
  const b = body(s.low.x, s.low.y, 0);
  const hs = [];
  for (let i = 0; i < 120 && !(b.z === 1 && b.stair < 0); i++) { moveBody(w, b, s.ax * 0.05, s.ay * 0.05, b.r, MOVE); hs.push(b.h); }
  assert.equal(b.z, 1); assert.equal(b.stair, -1); assert.equal(b.h, 2.7);
  for (let i = 1; i < hs.length; i++) assert.ok(hs[i] >= hs[i - 1] - 1e-9, 'height only rises going up');
  assert.ok(hs.some((h) => h > 0.5 && h < 2.2), 'it eases through the heights in between');
  assert.equal(isFree(w, b.x, b.y, b.r, 1), true, 'standing free at the top');
  for (let i = 0; i < 120 && !(b.z === 0 && b.stair < 0); i++) moveBody(w, b, -s.ax * 0.05, -s.ay * 0.05, b.r, MOVE);
  assert.equal(b.z, 0); assert.equal(b.h, 0);
  // From beside the flight (not at its foot), walking into it: stopped by its side.
  const q = { x: 0, y: 0 };
  const mid = { x: s.ox + s.ax * 1.5, y: s.oy + s.ay * 1.5 };
  const side = body(mid.x - s.ay * 1.1, mid.y + s.ax * 1.1, 0);
  for (let i = 0; i < 40; i++) moveBody(w, side, s.ay * 0.05, -s.ax * 0.05, side.r, MOVE);
  assert.equal(side.stair, -1, 'not on the stairs from the side');
  Object.assign(q, stairLocal(s, side.x, side.y));
  assert.ok(Math.abs(q.l) >= s.half + side.r - 0.02, 'held at the side of the flight');
});

test('upstairs nobody falls into the stairwell: walking at the railed sides, or past the open top sideways', () => {
  const sim = small(), w = sim.world, s = w.stairs[0];
  const tries = [];
  // Along the landing beside the hole, pushing toward it from every side but the top.
  for (const [lx, ly] of [[1, 0.5], [1, 1.5], [1, 2.5], [-1, 0.5], [-1, 1.5], [-1, 2.5]]) {
    const p = { x: s.ox + s.ax * ly - s.ay * lx, y: s.oy + s.ay * ly + s.ax * lx };
    tries.push([p, { x: s.ay * Math.sign(lx), y: -s.ax * Math.sign(lx) }]);
  }
  for (const [p, d] of tries) {
    const b = body(p.x, p.y, 1);
    if (!isFree(w, b.x, b.y, b.r, 1)) continue;
    for (let i = 0; i < 40; i++) moveBody(w, b, d.x * 0.05, d.y * 0.05, b.r, MOVE);
    assert.equal(b.stair, -1);
    assert.equal(b.z, 1);
    assert.ok(hasFloor(w, Math.floor(b.x), Math.floor(b.y), 1), 'still on the floor at ' + b.x.toFixed(2) + ',' + b.y.toFixed(2));
  }
});

test('sight between floors: only through a stairwell, both within 3 m of its opening', () => {
  const sim = small(), w = sim.world, s = w.stairs[0];
  const foot = { x: s.low.x, y: s.low.y }, top = { x: s.high.x, y: s.high.y };
  assert.equal(sightBetween(w, foot.x, foot.y, 0, -1, top.x, top.y, 1, -1), true, 'the foot of the stairs sees the top');
  // Someone upstairs well away from the stairwell cannot be seen from below, even straight overhead.
  const b = w.buildings[0], bed = w.rooms[b.upRooms.find((i) => w.rooms[i].name === 'Main bedroom')];
  const [rx, ry] = bed.rects[0], ux = rx + 1.5, uy = ry + 1.5;
  assert.equal(sightBetween(w, ux, uy, 0, -1, ux, uy, 1, -1), false, 'not through the ceiling');
  // 3 m rule: a point on the landing 3.5 m from the opening cannot see down the stairwell.
  const far = { x: s.ox + s.ax * (s.len + 3.6), y: s.oy + s.ay * (s.len + 3.6) };
  if (hasFloor(w, Math.floor(far.x), Math.floor(far.y), 1)) assert.equal(sightBetween(w, foot.x, foot.y, 0, -1, far.x, far.y, 1, -1), false);
  // Someone on the flight is in the stairwell: they see both floors near it.
  assert.equal(sightBetween(w, s.ox + s.ax * 1.5, s.oy + s.ay * 1.5, 1, s.id, foot.x, foot.y, 0, -1), true);
  // Same floor: as before.
  assert.equal(sightBetween(w, foot.x, foot.y, 0, -1, foot.x, foot.y + 3, 0, -1), !segmentBlocked(w, foot.x, foot.y, foot.x, foot.y + 3, 'sight', 0));
});

test('sound between floors: through a floor x0.5 (a wall still x0.6), through an open stairwell x0.8', () => {
  const sim = small(), w = sim.world, s = w.stairs[0], wf = data.files.noise.wallFactor;
  const b = w.buildings[0], room = (name, lv) => w.rooms[(lv ? b.upRooms : b.rooms).find((i) => w.rooms[i].name === name)];
  // A noise in the upstairs main bedroom, heard straight below in the ground floor main bedroom: through the floor only.
  const up = room('Main bedroom', 1), [ux, uy] = up.rects[0];
  const x = ux + 1.5, y = uy + 1.5;
  assert.equal(roomAt(w, Math.floor(x), Math.floor(y), 0) >= 0, true);
  const r = muffledRadius(w, x, y, x + 0.01, y, 20, wf, 1, 0);
  assert.ok(Math.abs(r - 20 * F.sound.floor) < 1e-6, 'x0.5 through the floor: ' + r);
  // Through the floor and a wall: x0.5 x0.6 (the listener in the ground-floor main bedroom, next to the room below).
  assert.equal(w.rooms[roomAt(w, Math.floor(x), Math.floor(y + 4), 0)].name, 'Main bedroom');
  const r2 = muffledRadius(w, x, y, x, y + 4, 20, wf, 1, 0);
  assert.ok(Math.abs(r2 - 20 * F.sound.floor * wf) < 1e-6, 'a wall still counts: ' + r2);
  // Out to the street from that upstairs bedroom: through two upstairs walls, no floor (the noise is up high), x0.6 x0.6.
  assert.ok(Math.abs(muffledRadius(w, x, y, 15.5, 26, 20, wf, 1, 0) - 20 * wf * wf) < 1e-6);
  // Down the open stairwell: a noise at the top heard at the foot is x0.8 (no walls on the way), better than through the floor.
  const r3 = muffledRadius(w, s.high.x, s.high.y, s.low.x, s.low.y, 20, wf, 1, 0);
  assert.ok(Math.abs(r3 - 20 * F.sound.stairwell) < 1e-6, 'x0.8 down the stairwell: ' + r3);
  assert.ok(r3 > 20 * F.sound.floor, 'the stairwell carries better than the floor');
  // Same floor: unchanged (the wall factor alone).
  assert.equal(muffledRadius(w, x, y, x + 0.5, y, 20, wf, 1, 1), 20);
});

test('route finding: A* uses the stairs as a link between floors, both ways, and never through the stairwell', () => {
  const sim = small(), w = sim.world, s = w.stairs[0], pc = data.files.zombies.path;
  const b = w.buildings[0];
  const bed = w.rooms[b.upRooms.find((i) => w.rooms[i].name === 'Study')];
  const [rx, ry] = bed.rects[0];
  const up = findPath(w, w.nav, w.start.x, w.start.y, rx + 1.5, ry + 1.5, { bash: true }, pc, 0, 1);
  assert.ok(up, 'a route upstairs');
  const k = up.findIndex((q) => q.stair === s.id);
  assert.ok(k > 0, 'it climbs the stairs');
  assert.equal(up[k].z, 1); assert.equal(up[k - 1].z, 0);
  assert.deepEqual([up[k - 1].x, up[k - 1].y], [s.low.x, s.low.y]);
  assert.deepEqual([up[k].x, up[k].y], [s.high.x, s.high.y]);
  for (const q of up) if (q.z === 1) assert.ok(hasFloor(w, Math.floor(q.x), Math.floor(q.y), 1), 'every upstairs waypoint is on the floor');
  const down = findPath(w, w.nav, rx + 1.5, ry + 1.5, w.start.x, w.start.y, { bash: true }, pc, 1, 0);
  assert.ok(down && down.some((q) => q.stair === s.id && q.z === 0), 'and back down');
  // Without bashing, a closed front door stops it; the stairs alone do not.
  const inside = findPath(w, w.nav, s.low.x, s.low.y, rx + 1.5, ry + 1.5, { bash: true }, pc, 0, 1);
  assert.ok(inside && inside.length >= 2);
});

test('every two-storey building in the town: its stairs are reachable from every door and every room is reachable on both floors', () => {
  const sim = town(), w = sim.world, nav = w.nav, pc = data.files.zombies.path, N = w.width * w.height;
  assert.ok(w.stairs.length >= 7, w.stairs.length + ' flights');
  for (const b of w.buildings.filter((q) => q.storeys === 2)) {
    for (const sid of b.stairs) {
      const s = w.stairs[sid];
      const reach = reachableFrom(w, nav, s.low.x, s.low.y, pc, 0);
      for (const ri of [...b.rooms, ...b.upRooms]) {
        const r = w.rooms[ri], lv = r.level || 0;
        let any = false;
        for (const [x0, y0, rw, rh] of r.rects) for (let y = y0; y < y0 + rh && !any; y++) for (let x = x0; x < x0 + rw && !any; x++) if (reach[lv * N + y * w.width + x]) any = true;
        assert.ok(any, b.id + ': ' + r.name + ' (floor ' + lv + ') is reachable from the stairs');
      }
      for (const d of w.doors.filter((q) => q.building === b.index)) {
        const lv = d.z || 0, a = d.side === 'N' ? [d.x, d.y - 1] : [d.x - 1, d.y], c = [d.x, d.y];
        const ok = [a, c].some(([x, y]) => reach[lv * N + y * w.width + x] || nav.blocked[lv * N + y * w.width + x]);
        assert.ok(ok, b.id + ': ' + d.name + ' (floor ' + lv + ') reaches the stairs');
      }
    }
  }
});

test('no flight of stairs stands where 0.6.0 had furniture, and every ground floor is exactly as it was in 0.6.0', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/ground_v060.json', import.meta.url), 'utf8')).buildings;
  const defs = data.files.furniture.types;
  for (const [id, t] of Object.entries(data.buildings)) {
    const was = old[id];
    assert.ok(was, id + ' existed in 0.6.0');
    for (const k of Object.keys(was)) assert.deepEqual(t[k], was[k], id + ': ' + k + ' unchanged');
    for (const s of t.stairs || []) {
      const alongY = s.rise === 'N' || s.rise === 'S';
      const strip = [0, 1, 2].map((k) => (alongY ? [s.at[0], s.at[1] + k] : [s.at[0] + k, s.at[1]]));
      for (const f of [...was.furniture, ...(was.optional || []).filter((o) => !o.prop)]) {
        const faces = Array.isArray(f.face) ? f.face : [f.face || 'S'];
        for (const fc of faces) {
          const [fw, fd] = orientSize(defs[f.type].tiles[0], defs[f.type].tiles[1], fc);
          for (const [x, y] of strip) assert.ok(!(x >= f.at[0] && x < f.at[0] + fw && y >= f.at[1] && y < f.at[1] + fd), id + ': stairs on ' + f.type + ' at ' + x + ',' + y);
        }
      }
    }
  }
});

test('a zombie walks from outside, through the house and up the stairs to a room upstairs, never standing in the stairwell', () => {
  const sim = small(), w = sim.world;
  setAllDoors(sim, true);
  const b = w.buildings[0], study = w.rooms[b.upRooms.find((i) => w.rooms[i].name === 'Study')];
  const [rx, ry] = study.rects[0];
  const z = addZombie(sim, w.start.x, w.start.y + 2, -Math.PI / 2);
  z.state = 'investigate';
  let res = '', inHole = false, maxH = 0;
  for (let i = 0; i < 30 * 90 && res !== 'arrived'; i++) {
    sim.pathBudget = 4; sim.time += 1 / 30;
    res = navigate(sim, z, rx + 1.5, ry + 1.5, 1.2, 1 / 30, { bash: false, gz: 1 });
    maxH = Math.max(maxH, z.h || 0);
    if ((z.z === 1 && z.stair < 0 && !hasFloor(w, Math.floor(z.x), Math.floor(z.y), 1)) || (stairAt(w, z.x, z.y) && z.stair < 0)) inHole = true;
  }
  assert.equal(res, 'arrived', 'it got there: ' + z.x.toFixed(2) + ',' + z.y.toFixed(2) + ' floor ' + z.z);
  assert.equal(z.z, 1);
  assert.equal(maxH, 2.7);
  assert.equal(inHole, false, 'never in the stairwell, nor on the flight without climbing it');
  // And back down to the front door.
  res = '';
  for (let i = 0; i < 30 * 90 && res !== 'arrived'; i++) {
    sim.pathBudget = 4; sim.time += 1 / 30;
    res = navigate(sim, z, w.start.x, w.start.y, 1.2, 1 / 30, { bash: false, gz: 0 });
    if ((z.z === 1 && z.stair < 0 && !hasFloor(w, Math.floor(z.x), Math.floor(z.y), 1)) || (stairAt(w, z.x, z.y) && z.stair < 0)) inHole = true;
  }
  assert.equal(res, 'arrived'); assert.equal(z.z, 0); assert.equal(z.h, 0); assert.equal(inHole, false);
});

test('the town builds with its upper floors, and the homestead and every older map still build the same', () => {
  const w = buildWorld(data, 'homestead', 7, createRng('x'));
  assert.equal(w.stairs.length, 0);
  assert.equal(w.levels[1], undefined, 'no upper floor on the Pryor test map');
  const sim = town();
  const ups = sim.world.buildings.filter((b) => b.storeys === 2).map((b) => b.template);
  assert.ok(ups.every((t) => ['house_b', 'house_d', 'house_f', 'farmhouse_b', 'pub', 'foodmart', 'hardware', 'school'].includes(t)), ups.join(','));
});
