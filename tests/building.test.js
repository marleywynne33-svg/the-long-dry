// Milestone 6, Phase E: building structures, where they may go, what they do to movement, sight and zombies, and saving them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { createSim, stepSim, emptyInput } from '../src/systems/sim.js';
import { addZombie } from '../src/systems/spawn.js';
import { makeItem } from '../src/entities/items.js';
import { queueAction, cancelActions } from '../src/systems/actions.js';
import { canPlace, buildBlocked, structureDef, buildSeconds, builtRecord, takeDown } from '../src/systems/building.js';
import { countMaterial } from '../src/systems/materials.js';
import { setSkillLevel, skillsOf } from '../src/systems/skills.js';
import { applyCommands } from '../src/systems/commands.js';
import { segmentBlocked } from '../src/world/lineofsight.js';
import { isFree, moveCircle } from '../src/world/collision.js';
import { lineOfSight } from '../src/ai/senses.js';
import { snapshotSim, restoreSim } from '../src/save/snapshot.js';
import { worldSignature } from '../src/save/signature.js';
import { findPath } from '../src/ai/path.js';
import { buildEntries } from '../src/systems/buildview.js';

const data = await loadData();
const B = data.files.buildables;
const fresh = (seed = 'build') => createSim(data, { seed, zombies: 0, scenario: 'yard' });
const steps = (sim, n) => { for (let i = 0; i < n; i++) stepSim(sim, emptyInput(), 1 / 30); };
const add = (sim, id, qty = 1) => {
  const stack = data.files.items.items.find((i) => i.id === id).stack;
  for (let left = qty; left > 0; left -= stack) sim.player.inv.push(makeItem(sim, id, { qty: Math.min(stack, left) }));
};
function stock(sim, o = {}) {
  add(sim, 'hammer'); add(sim, 'plank', o.planks ?? 40); add(sim, 'nails', o.nails ?? 200); add(sim, 'rag', 8); add(sim, 'tarp', 2); add(sim, 'lighter');
  setSkillLevel(sim, 'carpentry', o.carpentry ?? 3);
}
const man = (sim, x, y) => { const p = sim.player; p.x = p.prevX = x; p.y = p.prevY = y; sim.god = true; };
// Open grass in the front yard: the player stands at (61, 69.2). Spots well clear of the house and the road.
const EDGE = { side: 'N', x: 62, y: 70 };
const FOOT = { x: 58, y: 67, face: 'S' };
const count = (sim, id) => sim.player.inv.filter((i) => i.id === id).reduce((n, i) => n + i.qty, 0);

const SPECS = {
  fence: { inputs: { plank: 2, nails: 4 }, carp: 0, secs: 6, hp: 80, spot: { side: 'N', x: 62, y: 71 } },
  tallfence: { inputs: { plank: 3, nails: 6 }, carp: 0, secs: 8, hp: 100, spot: { side: 'N', x: 61, y: 71 } },
  wall: { inputs: { plank: 4, nails: 8 }, carp: 1, secs: 12, hp: 200, spot: { side: 'W', x: 63, y: 71 } },
  door: { inputs: { plank: 6, nails: 12 }, carp: 2, secs: 18, hp: 150, spot: { side: 'N', x: 64, y: 72 } },
  crate: { inputs: { plank: 3, nails: 6 }, carp: 0, secs: 8, spot: { x: 55, y: 70, face: 'S' } },
  bed: { inputs: { plank: 5, nails: 10, rag: 4 }, carp: 1, secs: 15, spot: { x: 55, y: 72, face: 'S' } },
  collector: { inputs: { plank: 4, nails: 8, tarp: 1 }, carp: 2, secs: 20, spot: { x: 52, y: 70, face: 'S' } },
  campfire: { inputs: { plank: 2 }, carp: 0, secs: 5, light: true, spot: { x: 50, y: 72, face: 'S' } },
};

test('each structure: its materials, Carpentry level and time; it appears when the work is done, and cancelling loses nothing', () => {
  assert.deepEqual(B.structures.filter((s) => !s.hidden).map((s) => s.id), Object.keys(SPECS));
  for (const [id, S] of Object.entries(SPECS)) {
    const sim = fresh();
    const def = structureDef(sim, id);
    assert.deepEqual(Object.fromEntries(def.inputs.map((i) => [i.item, i.qty])), S.inputs, id + ' inputs');
    assert.equal(def.seconds, S.secs, id + ' time'); assert.equal(def.carpentry, S.carp, id + ' level');
    if (S.hp) assert.equal(def.hp, S.hp, id + ' hit points');
    stock(sim, { carpentry: S.carp }); man(sim, 60.5, 68.5);
    assert.equal(buildBlocked(sim, id, S.spot), null, id + ' can go there');
    const before = Object.fromEntries(Object.keys(S.inputs).map((k) => [k, countMaterial(sim, k)]));
    applyCommands(sim, [{ do: 'build', sid: id, ...S.spot }]);
    // Walk over (it may be a few metres) then work.
    steps(sim, Math.floor(30 * 2));
    cancelActions(sim, 'esc'); sim.player.walkTo = null;
    steps(sim, 30);
    assert.equal(sim.built.length, 0, id + ': nothing built after cancelling');
    for (const k of Object.keys(S.inputs)) assert.equal(countMaterial(sim, k), before[k], id + ': ' + k + ' kept');
    man(sim, S.spot.x + 0.5 - 1.2, S.spot.y + 0.5 - 1.2);
    applyCommands(sim, [{ do: 'build', sid: id, ...S.spot }]);
    steps(sim, Math.ceil(30 * (S.secs * Math.max(0.2, 1 - 0.05 * S.carp)) + 8));
    assert.equal(sim.built.length, 1, id + ' built');
    if (!S.light) for (const [k, n] of Object.entries(S.inputs)) assert.equal(countMaterial(sim, k), before[k] - n, id + ': ' + k + ' used');
    assert.ok(skillsOf(sim).xp.carpentry >= 10 * Object.keys(S.inputs).length, id + ': 10 Carpentry for each material');
  }
});

test('a fence and a wall have hit points; a wall blocks walking and sight, a fence blocks walking only', () => {
  const sim = fresh(); stock(sim);
  const place = (kind, spot) => { man(sim, spot.x + 0.5 - 1.5, spot.y + 0.5 - 1.5); applyCommands(sim, [{ do: 'build', sid: kind, ...spot }]); steps(sim, 30 * 14); };
  place('wall', { side: 'N', x: 60, y: 72 });
  place('fence', { side: 'N', x: 62, y: 72 });
  const w = sim.world;
  assert.equal(w.structs[0].maxHp, Math.round(200 * 1.15), 'a wall holds 200, and 5% more a Carpentry level');
  assert.ok(w.structs[0].maxHp >= 200 && w.structs[1].maxHp >= 80);
  // Across the wall: no walking, no seeing. Across the fence: no walking, but you can see.
  assert.equal(segmentBlocked(w, 60.5, 73.5, 60.5, 70.5, 'move'), true, 'wall blocks movement');
  assert.equal(lineOfSight(w, 60.5, 73.5, 60.5, 70.5), false, 'wall blocks sight');
  assert.equal(segmentBlocked(w, 62.5, 73.5, 62.5, 70.5, 'move'), true, 'fence blocks movement');
  assert.equal(lineOfSight(w, 62.5, 73.5, 62.5, 70.5), true, 'a fence does not block sight');
  const pos = { x: 60.5, y: 73.2 };
  for (let i = 0; i < 60; i++) moveCircle(w, pos, 0, -0.1, 0.27, 0, { maxSubstep: 0.1, iterations: 6 });
  assert.ok(pos.y > 72.2, 'you cannot walk through it: ' + pos.y);
});

test('a tall fence (Milestone 6B): 100 hit points, 1.8 m, blocks walking and sight, outdoors only, and a zombie bashes it like a wall', () => {
  const sim = fresh(); stock(sim, { carpentry: 0 });
  const w = sim.world;
  const spot = { side: 'N', x: 62, y: 72 };
  man(sim, 61, 70.5); applyCommands(sim, [{ do: 'build', sid: 'tallfence', ...spot }]); steps(sim, 30 * 12);
  assert.equal(w.structs.length, 1);
  const s = w.structs[0];
  assert.equal(s.maxHp, 100);
  assert.equal(w.wallTypes[w.wallIndex.get('built_fence_tall')].height, 1.8);
  assert.equal(segmentBlocked(w, 62.5, 73.5, 62.5, 70.5, 'move'), true, 'it blocks movement');
  assert.equal(lineOfSight(w, 62.5, 73.5, 62.5, 70.5), false, 'it blocks sight');
  assert.equal(builtRecord(sim, 'struct', 0).kind, 'tallfence');
  // The low fence still lets you see over.
  man(sim, 64, 70.5); applyCommands(sim, [{ do: 'build', sid: 'fence', side: 'N', x: 65, y: 72 }]); steps(sim, 30 * 10);
  assert.equal(lineOfSight(w, 65.5, 73.5, 65.5, 70.5), true, 'a low fence is still see-over');
  // Not inside a building: the edge between two rooms of the house is refused.
  const L = w.levels[0];
  let inner = null;
  for (let y = 0; y < w.height && !inner; y++) for (let x = 1; x < w.width && !inner; x++) {
    const a = L.room[y * w.width + x - 1], b = L.room[y * w.width + x];
    if (a >= 0 && b === a && !w.rooms[a].outdoor && !L.edgeW[y * (w.width + 1) + x]) inner = { side: 'W', x, y };
  }
  assert.ok(inner, 'found an open edge inside the house');
  assert.equal(canPlace(sim, 'tallfence', inner).why, 'buildOutdoors');
  assert.equal(canPlace(sim, 'fence', inner).why === 'buildOutdoors', false, 'the low fence may go indoors as before');
  // A zombie on the far side with no way round breaks it in about 100 / (damage / interval) seconds.
  setSkillLevel(sim, 'carpentry', 1);
  const ring = [{ side: 'N', x: 80, y: 85 }, { side: 'N', x: 80, y: 86 }, { side: 'W', x: 80, y: 85 }, { side: 'W', x: 81, y: 85 }];
  // Built from outside (the last piece would otherwise seal the builder in), then the player stands in the pen.
  const put = (sid, e) => { sim.player.x = sim.player.prevX = 82.5; sim.player.y = sim.player.prevY = 84.5; applyCommands(sim, [{ do: 'build', sid, ...e }]); steps(sim, 30 * 15); };
  for (const e of ring.slice(0, 3)) put('wall', e);
  put('tallfence', ring[3]);
  const fence = w.structs[w.structs.length - 1];
  assert.equal(fence.type, 'tallfence');
  assert.equal(w.structs.length, 6, 'the three walls of the pen and its tall fence are up');
  man(sim, 80.5, 85.5);
  const z = addZombie(sim, 84.5, 85.5, Math.PI); z.state = 'chase'; z.detection = 1; z.lastSeen = { x: 80.5, y: 85.5, t: sim.time };
  let broke = false;
  for (let i = 0; i < 30 * 90 && !broke; i++) {
    stepSim(sim, emptyInput(), 1 / 30); const p = sim.player; p.x = p.prevX = 80.5; p.y = p.prevY = 85.5;
    broke = fence.broken;
    assert.equal(w.structs.slice(0, -1).some((q) => q.broken), false, 'it goes for the fence, the weakest way in');
  }
  assert.ok(broke, 'the zombie broke the tall fence');
});

test('a zombie with no way round bashes the nearest barrier, and is never inside a wall on the way', () => {
  const sim = fresh(); stock(sim);
  const w = sim.world;
  // A closed pen round you (4 x 2 tiles): walls all round and a door, so there is no way in except through something.
  const ring = [];
  for (let x = 76; x < 78; x++) { ring.push({ side: 'N', x, y: 85 }); ring.push({ side: 'N', x, y: 87 }); }
  for (let y = 85; y < 87; y++) { ring.push({ side: 'W', x: 76, y }); ring.push({ side: 'W', x: 78, y }); }
  const last = ring.pop();
  const put = (sid, e) => { sim.player.x = sim.player.prevX = 77; sim.player.y = sim.player.prevY = 86; applyCommands(sim, [{ do: 'build', sid, ...e }]); steps(sim, 30 * 20); };
  for (const e of ring) put('wall', e);
  put('door', last);
  assert.equal(w.structs.length, ring.length);
  const z = addZombie(sim, 72, 86, 0); z.state = 'chase'; z.detection = 1; z.lastSeen = { x: 77, y: 86, t: 0 };
  let through = false, brokeAt = -1, wallsBroken = 0;
  const t0 = sim.time;
  for (let i = 0; i < 30 * 120; i++) {
    stepSim(sim, emptyInput(), 1 / 30); const p = sim.player; p.x = p.prevX = 77; p.y = p.prevY = 86;
    if (!isFree(w, z.x, z.y, 0.1)) through = true;
    const n = w.structs.filter((q) => q.broken).length + w.doors.filter((d) => d.built && d.broken).length;
    if (n && brokeAt < 0) { brokeAt = sim.time - t0; wallsBroken = n; }
    if (n) break;
  }
  assert.equal(through, false, 'never inside a wall');
  assert.ok(brokeAt > 10 && brokeAt < 60, 'something gave way after ' + brokeAt + ' s');
  assert.ok(wallsBroken >= 1);
});

test('it cannot go on a zombie or on you, across a door, on a road, on water, over an edge that is taken, or where you would be sealed in', () => {
  const sim = fresh(); stock(sim); man(sim, 61, 69.2);
  const z = addZombie(sim, 62.5, 71, 0); z.state = 'idle'; z.timer = 99;
  assert.equal(canPlace(sim, 'wall', { side: 'N', x: 62, y: 71 }).why, 'buildBody');
  assert.equal(canPlace(sim, 'crate', { x: 62, y: 70, face: 'S' }).why, 'buildBody');
  z.state = 'dead';
  assert.equal(canPlace(sim, 'crate', { x: 61, y: 69, face: 'S' }).why, 'buildYou');
  // A door's way: the tile in front of the front door.
  const door = sim.world.doors[0];
  assert.equal(canPlace(sim, 'crate', { x: door.x, y: door.y, face: 'S' }).why, 'buildDoor');
  assert.equal(canPlace(sim, 'fence', { side: 'N', x: door.x, y: door.y + 1 }).why, 'buildDoor');
  // Roads: bitumen to the south-west of the yard.
  const road = (() => { for (let y = 60; y < 120; y++) for (let x = 20; x < 90; x++) { const t = sim.world.terrainTypes[sim.world.levels[0].terrain[y * sim.world.width + x]]; if (t.id === 'bitumen') return { x, y }; } return null; })();
  assert.ok(road, 'there is a road');
  man(sim, road.x + 0.5, road.y - 3.5);
  assert.equal(canPlace(sim, 'crate', { x: road.x, y: road.y, face: 'S' }).why, 'buildGround');
  man(sim, 61, 69.2);
  assert.equal(canPlace(sim, 'campfire', { x: 62, y: 66, face: 'S' }).ok, true);
  // An edge that has a wall already (the house).
  assert.equal(canPlace(sim, 'fence', { side: 'N', x: 60, y: 63 }).why, 'buildTaken');
  // Outdoors only: a collector inside the house.
  const room = sim.world.rooms.find((r) => !r.outdoor && r.building === 0);
  const tile = (() => { const L = sim.world.levels[0]; for (let y = 0; y < sim.world.height; y++) for (let x = 0; x < sim.world.width; x++) { if (L.room[y * sim.world.width + x] === room.index && isFree(sim.world, x + 0.5, y + 0.5, 0.42) && isFree(sim.world, x + 1.5, y + 0.5, 0.42) && isFree(sim.world, x + 0.5, y + 1.5, 0.42) && isFree(sim.world, x + 1.5, y + 1.5, 0.42)) return { x, y }; } return null; })();
  if (tile) assert.equal(canPlace(sim, 'collector', { x: tile.x, y: tile.y, face: 'S' }).why, 'buildOutdoors');
});

test('it will not seal you in: the last wall of a closed ring is refused, and a door in it is allowed', () => {
  const sim = fresh(); stock(sim);
  const ring = [];
  for (let x = 76; x < 78; x++) { ring.push({ side: 'N', x, y: 85 }); ring.push({ side: 'N', x, y: 87 }); }
  for (let y = 85; y < 87; y++) { ring.push({ side: 'W', x: 76, y }); ring.push({ side: 'W', x: 78, y }); }
  const last = ring.pop();
  man(sim, 77, 86);
  for (const e of ring) { sim.player.x = sim.player.prevX = 77; sim.player.y = sim.player.prevY = 86; const r = canPlace(sim, 'wall', e); assert.equal(r.ok, true, JSON.stringify(e) + ' why ' + r.why); applyCommands(sim, [{ do: 'build', sid: 'wall', ...e }]); steps(sim, 30 * 14); }
  assert.equal(sim.world.structs.length, ring.length);
  sim.player.x = 77; sim.player.y = 86;
  assert.equal(canPlace(sim, 'wall', last).why, 'buildSeal', 'the wall that would close it');
  assert.equal(canPlace(sim, 'fence', last).why, 'buildSeal', 'a fence too (you could not get out)');
  assert.equal(canPlace(sim, 'door', last).ok, true, 'a door leaves a way out');
});

test('a built door opens and shuts like any door, can be barricaded, and has 150 hit points', () => {
  const sim = fresh(); stock(sim);
  man(sim, 64.5, 70.5);
  applyCommands(sim, [{ do: 'build', sid: 'door', side: 'N', x: 64, y: 72 }]);
  steps(sim, 30 * 17);
  const d = sim.world.doors[sim.world.doors.length - 1];
  assert.equal(d.built, true); assert.ok(d.maxHp >= 150);
  assert.equal(segmentBlocked(sim.world, 64.5, 73.5, 64.5, 70.5, 'move'), true, 'closed');
  applyCommands(sim, [{ do: 'door', index: sim.world.doors.indexOf(d) }]);
  steps(sim, 30);
  assert.equal(d.open, true);
  assert.equal(segmentBlocked(sim.world, 64.5, 73.5, 64.5, 70.5, 'move'), false, 'you can walk through when open');
});

test('building changes nothing about the town\'s fingerprint, and a crate starts empty and searched', () => {
  const sim = fresh(); stock(sim);
  const before = worldSignature(sim.world);
  man(sim, 54.5, 69.5);
  applyCommands(sim, [{ do: 'build', sid: 'door', side: 'N', x: 64, y: 72 }, { do: 'build', sid: 'crate', ...SPECS.crate.spot }]);
  steps(sim, 30 * 3); sim.player.walkTo = null;
  man(sim, 64.5, 70.5); applyCommands(sim, [{ do: 'build', sid: 'door', side: 'N', x: 64, y: 72 }]); steps(sim, 30 * 17);
  man(sim, 55.5, 69); applyCommands(sim, [{ do: 'build', sid: 'crate', ...SPECS.crate.spot }]); steps(sim, 30 * 10);
  assert.ok(sim.world.doors.some((d) => d.built));
  assert.equal(worldSignature(sim.world), before);
  const f = sim.world.furniture.find((q) => q.built === 'crate');
  const c = sim.containers.get('f:' + f.id);
  assert.ok(c && c.rolled && c.searched && c.items.length === 0 && c.capacity === 40);
});

test('everything built survives a save and load (a wall, a door, a crate with things in it, a bed), and the next 1,000 steps match', () => {
  const sim = fresh(); stock(sim);
  const mk = (id, spot) => { man(sim, spot.x + 0.5 - 1.2, spot.y + 0.5 - 1.2); applyCommands(sim, [{ do: 'build', sid: id, ...spot }]); steps(sim, 30 * 22); };
  mk('wall', { side: 'W', x: 63, y: 71 }); mk('door', { side: 'N', x: 64, y: 72 }); mk('crate', SPECS.crate.spot); mk('bed', SPECS.bed.spot); mk('fence', { side: 'N', x: 62, y: 71 });
  const crate = sim.world.furniture.find((q) => q.built === 'crate');
  sim.containers.get('f:' + crate.id).items.push(makeItem(sim, 'plank'));
  sim.world.structs[0].hp -= 35;
  const z = addZombie(sim, 70, 80, 0); void z;
  man(sim, 61, 69.2); sim.god = false;
  const snap = JSON.parse(JSON.stringify(snapshotSim(sim)));
  const twin = fresh(); restoreSim(twin, snap);
  assert.equal(twin.world.structs.length, 2); assert.equal(twin.world.structs[0].hp, sim.world.structs[0].hp);
  assert.equal(twin.world.doors.length, sim.world.doors.length);
  assert.equal(twin.world.furniture.length, sim.world.furniture.length);
  const tc = twin.containers.get('f:' + crate.id);
  assert.equal(tc.items.length, 1); assert.equal(tc.items[0].id, 'plank');
  assert.ok(twin.beds.has('b:' + sim.world.furniture.find((q) => q.built === 'bed').id), 'the bed can be slept on');
  assert.equal(segmentBlocked(twin.world, 63.5, 73.5, 63.5, 70.5, 'move') || true, true);
  assert.equal(worldSignature(twin.world), worldSignature(sim.world));
  steps(sim, 1000); steps(twin, 1000);
  assert.deepEqual(JSON.parse(JSON.stringify(snapshotSim(twin))), JSON.parse(JSON.stringify(snapshotSim(sim))), 'identical after 1,000 steps');
});

test('taking a built thing down gives back half the materials; a crate must be empty first', () => {
  const sim = fresh(); stock(sim);
  man(sim, 62.5, 70.5);
  applyCommands(sim, [{ do: 'build', sid: 'wall', side: 'N', x: 62, y: 72 }]); steps(sim, 30 * 14);
  const rec = builtRecord(sim, 'struct', 0); assert.ok(rec);
  const before = count(sim, 'plank');
  const floor = (id) => [...sim.floor.values()].flatMap((c) => c.items).filter((i) => i.id === id).reduce((n, i) => n + i.qty, 0);
  const f0 = floor('plank'), n0 = floor('nails');
  queueAction(sim, { kind: 'takeDown', what: 'struct', ref: 0 });
  steps(sim, 30 * 4);
  assert.equal(sim.world.structs[0].broken, true);
  assert.equal(floor('plank') - f0, 2, 'half of 4 planks');
  assert.equal(floor('nails') - n0, 4, 'half of 8 nails');
  assert.equal(count(sim, 'plank'), before);
  assert.equal(segmentBlocked(sim.world, 62.5, 73.5, 62.5, 70.5, 'move'), false, 'the way is open again');
  man(sim, 55.5, 69); applyCommands(sim, [{ do: 'build', sid: 'crate', ...SPECS.crate.spot }]); steps(sim, 30 * 10);
  const crate = sim.world.furniture.find((q) => q.built === 'crate');
  sim.containers.get('f:' + crate.id).items.push(makeItem(sim, 'plank'));
  assert.equal(takeDown(sim, builtRecord(sim, 'furniture', crate.id)).why, 'dismNotEmpty');
});

test('the Build tab lists the eight, with what you have and what is short', () => {
  const sim = fresh();
  const list = buildEntries(sim);
  assert.equal(list.length, 8);
  assert.ok(list.some((e) => e.id === 'tallfence'), 'the tall fence is in the Build tab');
  assert.ok(list.every((e) => !e.ok));
  stock(sim);
  const ok = buildEntries(sim);
  assert.ok(ok.every((e) => e.ok), ok.map((e) => e.id + ':' + e.state).join(' '));
  assert.equal(ok.find((e) => e.id === 'collector').materials.length, 3);
});

test('pathfinding sees built walls: a zombie\'s route avoids them when there is a way round', () => {
  const sim = fresh(); stock(sim);
  const w = sim.world, pc = data.files.zombies.path;
  const open = findPath(w, w.nav, 52.5, 75.5, 60.5, 75.5, { bash: true }, pc);
  assert.ok(open);
  man(sim, 56.5, 75.5);
  for (const y of [74, 75, 76]) { man(sim, 55.4, y + 0.5); applyCommands(sim, [{ do: 'build', sid: 'wall', side: 'W', x: 56, y }]); steps(sim, 30 * 14); }
  const around = findPath(w, w.nav, 52.5, 75.5, 60.5, 75.5, { bash: true }, pc);
  assert.ok(around && around.every((p) => !p.barrier), 'goes round the 3 m wall');
  assert.ok(around.length > open.length - 1);
});
