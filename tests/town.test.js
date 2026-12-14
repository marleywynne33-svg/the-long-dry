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
  assert.equal(b.doors.length, a.doors.length);
  a.doors.forEach((d, i) => { const e = b.doors[i]; assert.equal(e.name, d.name); near(e.x - OX, d.x, 'door x'); near(e.y - OY, d.y, 'door y'); assert.equal(e.kind, d.kind); });
  assert.equal(b.furniture.length, a.furniture.length);
  a.furniture.forEach((f, i) => { const g = b.furniture[i]; assert.equal(g.type, f.type); assert.equal(g.face, f.face); near(g.x - OX, f.x, 'furniture x'); near(g.y - OY, f.y, 'furniture y'); assert.equal(g.id, f.id); });
  assert.equal(b.props.length, a.props.length, 'the same number of props (scatter included)');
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
  assert.equal(t(64, 128), 'dirt'); assert.equal(t(64, 190), 'dirt');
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
  assert.ok(seen.has(128 * 320 + 64), 'the road runs from the Pryor road to y 128');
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
