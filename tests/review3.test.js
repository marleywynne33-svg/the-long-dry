// Fixes from the Milestone 3 review, each pinned down so it stays fixed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { createSim, stepSim, emptyInput, teleportPlayer } from '../src/systems/sim.js';
import { putOnFloor, floorAt, markSearched, itemReachable } from '../src/systems/containers.js';
import { makeItem } from '../src/entities/items.js';
import { giveWeapon } from '../src/systems/items.js';
import { moveItem } from '../src/systems/inventory.js';
import { itemChoices } from '../src/systems/choices.js';
import { segmentBlocked } from '../src/world/lineofsight.js';

const data = await loadData();
const DT = 1 / 30;
const run = (sim, s, extra = {}) => { for (let i = 0; i < Math.round(s / DT); i++) stepSim(sim, { ...emptyInput(), ...extra }, DT); };
const fresh = (scenario = 'kitchen') => createSim(data, { seed: 'review3', zombies: 0, scenario });

test('E never takes a weapon through a wall, and swapping one takes time', () => {
  const sim = fresh();
  const p = sim.player;
  // The kitchen's north wall is y = 52: an axe just outside it, the player just inside.
  teleportPlayer(sim, 59.5, 52.45);
  const axe = makeItem(sim, 'axe');
  putOnFloor(sim, axe, 59.5, 51.6);
  assert.ok(segmentBlocked(sim.world, p.x, p.y, 59.5, 51.6, 'sound', 0), 'the wall is between');
  p.facing = -Math.PI / 2;
  run(sim, 2, { interactPressed: true });
  assert.ok(!p.inv.includes(axe) && sim.items.includes(axe), 'the axe stays outside');
  // In the yard, in reach: E queues a swap that takes as long as moving it and readying it.
  const yard = fresh('yard');
  const heldBat = giveWeapon(yard, 'bat');
  const q = yard.player;
  const pipe = makeItem(yard, 'steel_pipe');
  putOnFloor(yard, pipe, q.x + 0.6, q.y);
  q.facing = 0;
  stepSim(yard, { ...emptyInput(), interactPressed: true }, DT);
  assert.equal(q.queue[0] && q.queue[0].kind, 'swap');
  const S = data.files.actions.seconds, want = S.moveBase + S.movePerKg * 1.8 + S.equip;
  assert.ok(Math.abs(q.queue[0].dur - want) < 1e-9, 'move plus equip time');
  run(yard, want - 0.1);
  assert.equal(q.weapon.type, 'bat', 'not yet');
  run(yard, 0.2);
  assert.equal(q.weapon.type, 'pipe', 'now the pipe');
  assert.ok(yard.items.includes(heldBat) && itemReachable(yard, heldBat), 'the bat you held is put down within reach');
});

test('anything put down beside you stays on your side of the wall', () => {
  const sim = fresh();
  const p = sim.player;
  teleportPlayer(sim, 59.5, 52.3);
  const bat = giveWeapon(sim, 'bat');
  p.facing = 0.9; // the put-down spot (facing + 2.2) would be beyond the north wall
  const pipe = makeItem(sim, 'steel_pipe');
  putOnFloor(sim, pipe, p.x + 0.5, p.y + 0.3);
  stepSim(sim, { ...emptyInput(), interactPressed: true }, DT);
  run(sim, 3);
  assert.ok(sim.items.includes(bat), 'the bat was put down');
  assert.ok(!segmentBlocked(sim.world, p.x, p.y, bat.x, bat.y, 'sound', 0), 'on this side of the wall');
});

test('reach to a thing on the floor is measured to the thing, not its tile', () => {
  const sim = fresh('yard');
  const p = sim.player;
  const tx = Math.floor(p.x) + 1, ty = Math.floor(p.y);
  const far = makeItem(sim, 'apple');
  putOnFloor(sim, far, p.x + 1.7, p.y);
  const tile = floorAt(sim, Math.floor(p.x + 1.7), Math.floor(p.y));
  void tx; void ty;
  const r = moveItem(sim, tile.id, 'inv', far.uid);
  assert.equal(r.ok, false); assert.equal(r.reason, 'outOfReach');
});

test('a torch on the belt can be dropped straight from the menu', () => {
  const sim = fresh('yard');
  const t = makeItem(sim, 'torch'); t.slot = 'belt'; sim.player.inv.push(t);
  const drop = itemChoices(sim, 'inv', t).options.find((o) => o.label === 'Drop');
  assert.equal(drop.ok, true);
  stepSim(sim, { ...emptyInput(), commands: drop.cmds }, DT);
  run(sim, 1.2);
  assert.ok(!sim.player.inv.includes(t) && sim.items.includes(t), 'on the floor now');
});

test('pressing E twice searches once; Take all twice queues each thing once', () => {
  const sim = fresh();
  const fridge = [...sim.containers.values()].find((c) => c.kind === 'fridge');
  teleportPlayer(sim, fridge.x, fridge.box[3] + 0.5);
  stepSim(sim, { ...emptyInput(), commands: [{ do: 'search', id: fridge.id }, { do: 'search', id: fridge.id }] }, DT);
  assert.equal(sim.player.queue.filter((a) => a.kind === 'search').length, 1);
  run(sim, 1.6);
  stepSim(sim, { ...emptyInput(), commands: [{ do: 'takeAll', from: fridge.id }, { do: 'takeAll', from: fridge.id }] }, DT);
  const uids = sim.player.queue.map((a) => a.uid);
  assert.equal(new Set(uids).size, uids.length, 'no thing queued twice');
  assert.equal(uids.length, fridge.items.length);
  markSearched(sim, fridge);
});

test('over 150%, Take says you are carrying too much rather than that it is too heavy', () => {
  const sim = fresh();
  const fridge = [...sim.containers.values()].find((c) => c.kind === 'fridge');
  teleportPlayer(sim, fridge.x, fridge.box[3] + 0.5);
  markSearched(sim, fridge);
  for (let i = 0; i < 20; i++) sim.player.inv.push(makeItem(sim, 'plank'));
  const take = itemChoices(sim, fridge.id, fridge.items[0]).options.find((o) => o.label === 'Take');
  assert.equal(take.ok, false);
  assert.equal(take.why, data.files.text.inventory.why.overloaded);
});
