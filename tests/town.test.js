// The town map (Milestone 5, A): the Pryor place is stamped into it unchanged, the world is in chunks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { createSim } from '../src/systems/sim.js';
import { ensureContents } from '../src/systems/containers.js';

const data = await loadData();
const OX = 0, OY = 192, SEED = 'pryor-unchanged';
const old = createSim(data, { seed: SEED, zombies: 0, mapId: 'homestead' });
const town = createSim(data, { seed: SEED, zombies: 0, mapId: 'carrow' });
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} vs ${b}`);

test('the town is 320 x 320 m in 32 x 32 chunks, with the Pryor place stamped at 0,192', () => {
  const w = town.world;
  assert.deepEqual([w.width, w.height, w.chunkSize], [320, 320, 32]);
  assert.equal(Math.ceil(w.width / w.chunkSize) * Math.ceil(w.height / w.chunkSize), 100);
  assert.deepEqual(w.blocks, [{ id: 'pryor', map: 'homestead', name: old.world.mapName, title: 'Pryor place', x: 0, y: 192, w: 128, h: 128 }]);
  assert.deepEqual([town.player.x, town.player.y], [63.5, 252.5]);
});

test('every tile and edge of the Pryor block is exactly as in the homestead map', () => {
  const a = old.world, b = town.world, La = a.levels[0], Lb = b.levels[0];
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const i = y * 128 + x, j = (y + OY) * 320 + x + OX;
      assert.equal(Lb.terrain[j], La.terrain[i], `terrain ${x},${y}`);
      assert.equal(Lb.room[j], La.room[i], `room ${x},${y}`);
    }
  }
  for (let y = 0; y <= 128; y++) {
    for (let x = 0; x < 128; x++) {
      const i = y * 128 + x, j = (y + OY) * 320 + x + OX;
      assert.equal(Lb.edgeN[j], La.edgeN[i], `edgeN ${x},${y}`);
      assert.equal(Lb.featN[j], La.featN[i]);
      assert.equal(Lb.doorN[j], La.doorN[i]);
    }
  }
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x <= 128; x++) {
      const i = y * 129 + x, j = (y + OY) * 321 + x + OX;
      assert.equal(Lb.edgeW[j], La.edgeW[i], `edgeW ${x},${y}`);
      assert.equal(Lb.featW[j], La.featW[i]);
      assert.equal(Lb.doorW[j], La.doorW[i]);
    }
  }
});

test('buildings, rooms, doors, furniture and props are the same things in the same order, shifted', () => {
  const a = old.world, b = town.world;
  assert.deepEqual(b.buildings.slice(0, a.buildings.length).map((q) => [q.id, q.template, q.x - OX, q.y - OY, q.w, q.h]), a.buildings.map((q) => [q.id, q.template, q.x, q.y, q.w, q.h]));
  assert.deepEqual(b.rooms.slice(0, a.rooms.length).map((r) => [r.id, r.name, r.type, r.outdoor, r.tiles]), a.rooms.map((r) => [r.id, r.name, r.type, r.outdoor, r.tiles]));
  assert.ok(b.doors.length >= a.doors.length);
  a.doors.forEach((d, i) => { const e = b.doors[i]; assert.equal(e.name, d.name); near(e.x - OX, d.x, 'door x'); near(e.y - OY, d.y, 'door y'); assert.equal(e.kind, d.kind); });
  assert.ok(b.furniture.length >= a.furniture.length, 'the Pryor furniture comes first, in the same order');
  a.furniture.forEach((f, i) => { const g = b.furniture[i]; assert.equal(g.type, f.type); assert.equal(g.face, f.face); near(g.x - OX, f.x, 'furniture x'); near(g.y - OY, f.y, 'furniture y'); assert.equal(g.id, f.id); });
  assert.ok(b.props.length >= a.props.length, 'the Pryor props (scatter included) come first, in the same order');
  a.props.forEach((p, i) => { const q = b.props[i]; assert.equal(q.type, p.type); near(q.x - OX, p.x, 'prop x'); near(q.y - OY, p.y, 'prop y'); assert.equal(q.variant, p.variant, `prop ${i} (${p.type}) keeps its look`); });
  assert.equal(b.roadLines[0].y - OY, a.roadLines[0].y);
});

test('the same containers hold the same loot, and the starting things are where they were', () => {
  const ids = [...old.containers.keys()];
  assert.ok(ids.length > 20);
  for (const id of ids) {
    const c = old.containers.get(id), d = town.containers.get(id);
    assert.ok(d, 'container ' + id);
    near(d.x - OX, c.x, id + ' x'); near(d.y - OY, c.y, id + ' y');
    ensureContents(old, c); ensureContents(town, d);
    assert.deepEqual(d.items.map((i) => [i.id, i.qty, i.cond, i.uses, i.age]), c.items.map((i) => [i.id, i.qty, i.cond, i.uses, i.age]), 'loot in ' + id);
  }
  const lying = (s) => [...s.floor.values()].flatMap((c) => c.items.map((i) => [i.id, +(i.x - (s === town ? OX : 0)).toFixed(3), +(i.y - (s === town ? OY : 0)).toFixed(3)])).sort();
  assert.deepEqual(lying(town), lying(old));
});

test('the Pryor link road meets Carrow Creek Road with a bend outside the block', () => {
  const w = town.world, L = w.levels[0], t = (x, y) => w.terrainTypes[L.terrain[y * 320 + x]].id;
  assert.equal(t(64, 135), 'dirt'); assert.equal(t(64, 190), 'dirt'); assert.equal(t(64, 127), 'bitumen', 'it meets Main Street'); assert.equal(t(64, 128), 'dirt');
  assert.equal(t(100, 188), 'dirt', 'east along the top of the block');
  assert.equal(t(131, 230), 'dirt', 'south along its east side');
  assert.equal(t(131, 271), 'bitumen', 'joins the sealed road');
  assert.equal(t(127, 271), 'bitumen', 'which is the road inside the block');
  // Walk it: a flood fill from the start over free ground reaches the top of the link road.
  const free = (x, y) => w.terrainTypes[L.terrain[y * 320 + x]].walkable !== false;
  const seen = new Set(), q = [[131, 271]];
  while (q.length) {
    const [x, y] = q.pop(), k = y * 320 + x;
    if (seen.has(k) || !free(x, y) || !['dirt', 'bitumen'].includes(t(x, y))) continue;
    seen.add(k);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (x + dx >= 0 && y + dy >= 0 && x + dx < 320 && y + dy < 320) q.push([x + dx, y + dy]);
  }
  assert.ok(seen.has(135 * 320 + 64), 'the road runs from the Pryor road up to Main Street');
});

test('chunk helpers: the 5 x 5 window, clipping at the map edge, and the buckets find what is there', async () => {
  const { chunkGrid, chunkIdAt, windowAround, inWindow, buildChunkIndex } = await import('../src/world/chunks.js');
  const w = town.world;
  assert.deepEqual(chunkGrid(w), { cols: 10, rows: 10 });
  assert.equal(chunkIdAt(w, 0.5, 0.5), 0); assert.equal(chunkIdAt(w, 319.9, 319.9), 99); assert.equal(chunkIdAt(w, 63.5, 252.5), 7 * 10 + 1);
  assert.equal(windowAround(w, 160, 160).length, 25);
  assert.equal(windowAround(w, 5, 5).length, 9, 'a corner keeps 3 x 3');
  assert.equal(windowAround(w, 160, 5).length, 15, 'an edge keeps 5 x 3');
  assert.ok(inWindow(w, 160, 160, 160 + 64, 160 - 64) && !inWindow(w, 160, 160, 160 + 96, 160));
  const idx = buildChunkIndex(w);
  const house = w.buildings.find((b) => b.id === 'house');
  assert.ok(idx.buildings[chunkIdAt(w, house.x + 1, house.y + 1)].includes(w.buildings.indexOf(house)));
  const total = idx.furniture.reduce((n, a) => n + a.length, 0);
  assert.ok(total >= w.furniture.length && total < w.furniture.length * 1.5, 'each piece is in at least one chunk');
  assert.equal(idx.props.reduce((n, a) => n + a.length, 0), w.props.length);
});

test('a new game is in Carrow Creek; scenarios without a map stay on the old test map', () => {
  assert.equal(createSim(data, { seed: 'x', zombies: 0, scenario: 'new_town' }).world.mapId, 'carrow');
  assert.equal(createSim(data, { seed: 'x', zombies: 0, scenario: 'yard' }).world.mapId, 'homestead');
  assert.equal(createSim(data, { seed: 'x', zombies: 0 }).world.mapId, 'homestead');
});

test('a locked door says Locked, and a crowbar forces it in 8 s with 12 m of noise at the start and when it gives', async () => {
  const { stepSim, emptyInput } = await import('../src/systems/sim.js');
  const { doorChoices } = await import('../src/systems/choices.js');
  const { makeItem } = await import('../src/entities/items.js');
  const sim = createSim(data, { seed: 'locks', zombies: 0, scenario: 'inside' });
  const door = sim.world.doors.find((d) => d.name === 'Back door');
  door.locked = true;
  const c = { x: door.x + (door.side === 'N' ? 0.5 : 0), y: door.y + (door.side === 'N' ? 0 : 0.5) };
  sim.player.x = c.x + (door.side === 'N' ? 0 : 0.7); sim.player.y = c.y + (door.side === 'N' ? 0.7 : 0);
  const noises = [], msgs = [];
  sim.bus.on('noise', (e) => noises.push([e.kind, e.radius]));
  sim.bus.on('message', (e) => msgs.push(e.text));
  const ch = doorChoices(sim, door, true);
  assert.equal(ch.options[0].label, 'Locked'); assert.equal(ch.options[0].ok, false);
  const force = () => ch.options.find((o) => o.label.startsWith('Force'));
  assert.equal(force().ok, false); assert.equal(force().why, 'You need a crowbar.');
  sim.player.inv.push(makeItem(sim, 'crowbar'));
  const ch2 = doorChoices(sim, door, true);
  assert.equal(ch2.options.find((o) => o.label.startsWith('Force')).ok, true);
  // E on a locked door says so (and hints at the crowbar once you carry one).
  stepSim(sim, { ...emptyInput(), commands: [{ do: 'door', index: sim.world.doors.indexOf(door) }] }, 1 / 30);
  assert.equal(door.open, false);
  stepSim(sim, { ...emptyInput(), commands: [{ do: 'force', index: sim.world.doors.indexOf(door) }] }, 1 / 30);
  assert.deepEqual(noises.at(-1), ['forceDoor', 12], 'noise as it starts');
  for (let i = 0; i < 30 * 7.8; i++) stepSim(sim, emptyInput(), 1 / 30);
  assert.equal(door.locked, true, 'not yet at 7.8 s');
  for (let i = 0; i < 30 * 0.5; i++) stepSim(sim, emptyInput(), 1 / 30);
  assert.equal(door.locked, false); assert.equal(door.open, true);
  assert.equal(noises.filter(([k]) => k === 'forceDoor').length, 2, 'and again when it gives');
  assert.ok(msgs.includes('You force the door. It gives with a crack.'));
});

test('walking away cancels forcing a door: the door stays locked', async () => {
  const { stepSim, emptyInput } = await import('../src/systems/sim.js');
  const { makeItem } = await import('../src/entities/items.js');
  const sim = createSim(data, { seed: 'locks2', zombies: 0, scenario: 'inside' });
  const door = sim.world.doors.find((d) => d.name === 'Back door');
  door.locked = true;
  sim.player.x = door.x + (door.side === 'N' ? 0.5 : 0.7); sim.player.y = door.y + (door.side === 'N' ? 0.7 : 0.5);
  sim.player.inv.push(makeItem(sim, 'crowbar'));
  stepSim(sim, { ...emptyInput(), commands: [{ do: 'force', index: sim.world.doors.indexOf(door) }] }, 1 / 30);
  for (let i = 0; i < 60; i++) stepSim(sim, emptyInput(), 1 / 30);
  const inp = emptyInput(); inp.moveX = 1;
  stepSim(sim, inp, 1 / 30);
  for (let i = 0; i < 30 * 10; i++) stepSim(sim, emptyInput(), 1 / 30);
  assert.equal(door.locked, true);
});

test('you can walk from the Pryor place out onto the road and up to Main Street (the old road barriers are hidden)', async () => {
  const { validateTown, reachableGrid } = await import('../src/world/validate.js');
  const w = town.world;
  const g = reachableGrid(w, w.start.x, w.start.y, 0.25);
  const at = (x, y) => g.reached[Math.round(y / g.step) * g.cols + Math.round(x / g.step)] === 1;
  assert.ok(at(100, 271.5), 'the Pryor road');
  assert.ok(at(131, 240), 'the bend'); assert.ok(at(64, 150), 'the link road'); assert.ok(at(160, 124), 'Main Street');
  const barriers = w.props.filter((p) => p.type === 'barrier' && p.x > 100 && p.x < 108);
  assert.ok(barriers.length === 8 && barriers.every((p) => p.hidden && p.collide === null), 'the barriers are still in the list (ids unchanged) but no longer there');
  assert.deepEqual(validateTown(w, 0.25, data.files.loot.reach), []);
});

test('a mirrored template is the same building flipped: rooms, doors, furniture, roofs and hinges all follow', async () => {
  const { mirrorTemplate } = await import('../src/world/mirror.js');
  const furn = data.files.furniture.types;
  const t = data.buildings.farmhouse_weatherboard;
  for (const mode of ['x', 'y', 'xy']) {
    const m = mirrorTemplate(t, mode, furn);
    const [W, H] = t.size;
    assert.deepEqual(m.size, t.size);
    // Mirroring twice gives the original back.
    const back = mirrorTemplate(m, mode, furn);
    assert.deepEqual(back.rooms, t.rooms, mode + ' rooms'); assert.deepEqual(back.openings.map((o) => [o.edge, o.at, o.hinge]), t.openings.map((o) => [o.edge, o.at, o.hinge]), mode + ' openings');
    assert.deepEqual(back.furniture.map((f) => [f.type, f.at, f.face || 'S']), t.furniture.map((f) => [f.type, f.at, f.face || 'S']), mode + ' furniture');
    assert.deepEqual(back.roofs.map((r) => [r.rect, r.slope]), t.roofs.map((r) => [r.rect, r.slope]), mode + ' roofs');
    // Tile for tile the rooms cover the same area.
    const area = (tp) => tp.rooms.map((r) => r.rects.reduce((n, q) => n + q[2] * q[3], 0));
    assert.deepEqual(area(m), area(t));
    for (const r of m.rooms) for (const [x, y, w, d] of r.rects) assert.ok(x >= 0 && y >= 0 && x + w <= W && y + d <= H, 'inside the building');
  }
  // The farmhouse's front door is on the north edge of the verandah row: flipped north-south it moves to the other end.
  const my = mirrorTemplate(t, 'y', furn);
  const front = t.openings.find((o) => o.name === 'Front door'), flipped = my.openings.find((o) => o.name === 'Front door');
  assert.deepEqual([flipped.at[0], flipped.at[1]], [front.at[0], t.size[1] - front.at[1]]);
});

test('every mirror of the Pryor farmhouse can be built, and its doors and containers are reachable', async () => {
  const { buildWorld } = await import('../src/world/mapbuild.js');
  const { validateWorld, validateTown } = await import('../src/world/validate.js');
  const { createRng, seedToU32 } = await import('../src/core/random.js');
  for (const mode of ['x', 'y', 'xy']) {
    const d2 = structuredClone(data);
    d2.maps.mirrorcheck = { ...d2.maps.homestead, id: 'mirrorcheck', buildings: [{ template: 'farmhouse_weatherboard', at: [56, 52], id: 'house', mirror: mode }, d2.maps.homestead.buildings[1]] };
    const w = buildWorld(d2, 'mirrorcheck', seedToU32('m'), createRng('m'));
    const problems = [...validateWorld(w, 0.25), ...validateTown(w, 0.25, d2.files.loot.reach)].filter((p) => !/Start position|start position/.test(p));
    assert.deepEqual(problems, [], mode);
  }
});

// ---- The whole town (Milestone 5, D and E) ----
import { buildWorld } from '../src/world/mapbuild.js';
import { createRng, seedToU32 } from '../src/core/random.js';
import { validateWorld, validateTown } from '../src/world/validate.js';
import { rollLoot } from '../src/systems/loot.js';

test('no two buildings overlap, all stand on the map, and every door, room and container can be reached from the start (6 seeds)', () => {
  for (const seed of ['a', 'b', 'lint', 'town', 'x1', 'x2']) {
    const w = buildWorld(data, 'carrow', seedToU32(seed), createRng(seed));
    const problems = [...validateWorld(w, 0.25), ...validateTown(w, 0.25, data.files.loot.reach)];
    assert.deepEqual(problems, [], 'seed ' + seed);
    assert.ok(w.buildings.length >= 68, w.buildings.length + ' buildings');
  }
});

test('the brief\'s buildings are where the brief puts them, with the right sizes', () => {
  const w = buildWorld(data, 'carrow', 1, createRng('t'));
  const at = (id) => w.buildings.find((b) => b.id === id);
  const spec = { pub: [150, 98, 22, 18], servo: [228, 98, 18, 16], foodmart: [150, 132, 28, 22], chemist: [182, 132, 12, 14], clinic: [208, 132, 18, 18], police: [208, 98, 16, 16], hardware: [120, 132, 24, 18], hall: [122, 98, 20, 16], school: [232, 134, 40, 30], rural: [254, 98, 22, 16], siding_shed: [228, 42, 22, 10] };
  for (const [id, [x, y, bw, bh]] of Object.entries(spec)) assert.deepEqual([at(id).x, at(id).y, at(id).w, at(id).h], [x, y, bw, bh], id);
  // 30 houses on 11 x 11 lots at the listed corners.
  const lots = [[92, 62], [106, 62], [120, 62], [134, 62], [148, 62], [162, 62], [176, 62], [92, 83], [106, 83], [120, 83], [134, 83], [148, 83], [162, 83], [176, 83], [92, 158], [106, 158], [120, 158], [134, 158], [148, 158], [162, 158], [176, 158], [92, 177], [106, 177], [120, 177], [134, 177], [148, 177], [162, 177], [176, 177], [74, 96], [74, 135]];
  const houses = w.buildings.filter((b) => /^house_\d+$/.test(b.id));
  assert.equal(houses.length, 30);
  houses.forEach((b, i) => { const [lx, ly] = lots[i]; assert.ok(b.x >= lx && b.y >= ly && b.x + b.w <= lx + 11 && b.y + b.h <= ly + 11, b.id + ' is on its lot'); });
  // Seven farms, each with a house and a shed.
  for (const f of ['kerrigan', 'osei', 'delaney', 'vukovic', 'nguyen', 'amaro', 'whitlock']) assert.ok(at(f + '_house') && at(f + '_shed'), f);
  // At least six house designs between the 30 houses.
  assert.ok(new Set(houses.map((b) => b.template)).size >= 6);
});

test('the same seed gives the same town and the same loot; another seed gives a different one', () => {
  const sig = (seed) => {
    const sim = createSim(data, { seed, zombies: 0, scenario: 'new_town' });
    const furn = sim.world.furniture.map((f) => f.type + f.x + ',' + f.y + f.face).join('|');
    const loot = [...sim.containers.values()].filter((c) => c.kind !== 'body').slice(0, 400).map((c) => c.id + ':' + rollLoot(sim, c).map((i) => i.id + i.qty).join(',')).join('|');
    return [furn, loot];
  };
  const a = sig('same'), b = sig('same'), c = sig('other');
  assert.equal(a[0], b[0]); assert.equal(a[1], b[1]);
  assert.notEqual(a[1], c[1], 'the loot differs');
  assert.notEqual(a[0], c[0], 'the clutter differs');
});

// ---- A 0.5.0 save names containers, doors and windows by number: later versions must keep every one where it was ----
import { readFileSync } from 'node:fs';

test('every container, door and window of the 0.5.0 town is still the same thing in the same place (4 seeds)', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/containers_v2.json', import.meta.url), 'utf8'));
  for (const [seed, rows] of Object.entries(old.seeds)) {
    const sim = createSim(data, { seed, scenario: 'new_town', zombies: 0 });
    for (const [id, kind, type, x, y] of rows) {
      const c = sim.containers.get(id);
      assert.ok(c, seed + ': ' + id + ' (' + type + ') is gone');
      assert.deepEqual([c.kind, c.furnType, +c.x.toFixed(2), +c.y.toFixed(2)], [kind, type, x, y], seed + ': ' + id + ' moved or changed');
    }
    const w = sim.world;
    assert.deepEqual(w.doors.slice(0, old.doors.length).map((d) => [d.x, d.y, d.side, d.name, d.kind]), old.doors, 'doors keep their numbers');
    assert.deepEqual(w.windows.slice(0, old.windows.length).map((d) => [d.x, d.y, d.side]), old.windows, 'windows keep their numbers');
  }
});
