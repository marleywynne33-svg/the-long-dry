// Carrying (Milestone 3): limits, every load stage at its boundaries, and moves that never lose or
// copy an item.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { createSim, teleportPlayer } from '../src/systems/sim.js';
import { carryLimit, carriedWeight, loadInfo, moveItem, takeAll, carryRoomFor } from '../src/systems/inventory.js';
import { markSearched, getContainer, floorAt } from '../src/systems/containers.js';
import { makeItem, countItems } from '../src/entities/items.js';
import { createRng, int, pick } from '../src/core/random.js';

async function bare() {
  const sim = createSim(await loadData(), { seed: 'carry', zombies: 0 });
  return sim;
}
/** Carry exactly kg of nails (0.01 kg each, stacks of 100) on top of what is held. */
function carryNails(sim, kg) {
  sim.player.inv = sim.player.inv.filter((i) => i.id !== 'nails');
  let n = Math.round(kg / 0.01);
  while (n > 0) { const q = Math.min(100, n); sim.player.inv.push(makeItem(sim, 'nails', { qty: q })); n -= q; }
}

test('12 kg is comfortable; bags add 1, 3, 6 and 8; worn clothing does not count, bags do', async () => {
  const sim = await bare();
  assert.equal(carryLimit(sim), 12);
  assert.equal(carriedWeight(sim), 0, 'shirt, jeans and boots worn weigh nothing');
  for (const [id, slot, add] of [['fanny_pack', 'belt', 1], ['shopping_bag', 'off', 3], ['backpack', 'back', 6]]) {
    const b = makeItem(sim, id); b.slot = slot; sim.player.inv.push(b);
    assert.equal(carryLimit(sim) - 12 - (id === 'shopping_bag' ? 1 : id === 'backpack' ? 4 : 0), add, id);
  }
  assert.equal(carryLimit(sim), 22);
  assert.ok(Math.abs(carriedWeight(sim) - (0.2 + 0.05 + 0.8)) < 1e-9, 'the bags themselves count');
  sim.player.inv = sim.player.inv.filter((i) => i.id !== 'backpack');
  const d = makeItem(sim, 'duffel_bag'); d.slot = 'back'; sim.player.inv.push(d);
  assert.equal(carryLimit(sim), 24);
  const jumper = makeItem(sim, 'jumper'); sim.player.inv.push(jumper);
  assert.ok(Math.abs(carriedWeight(sim) - (0.2 + 0.05 + 1 + 0.6)) < 1e-9, 'clothing carried, not worn, counts');
});

test('every load stage at its boundaries', async () => {
  const sim = await bare();
  const at = (kg) => { carryNails(sim, kg); return loadInfo(sim); };
  const cases = [[0, 0], [12, 0], [12.01, 1], [15, 1], [15.01, 2], [18, 2], [18.01, 3]];
  for (const [kg, stage] of cases) assert.equal(at(kg).index, stage, kg + ' kg');
  const s = sim.data.files.player.carry.stages;
  assert.deepEqual(s.map((x) => [x.speed, x.stamina, x.run]), [[1, 1, true], [0.9, 1.25, true], [0.75, 1.5, false], [0.75, 1.5, false]]);
  assert.equal(at(18).canPickUp, true);
  assert.equal(at(18.01).canPickUp, false);
  for (const st of s) assert.ok(st.word.length > 2, 'each stage has a word for the HUD');
  // Picking up stops at 150%: with 17.9 kg, 10 nails fit (to 18.0) but not 11.
  carryNails(sim, 17.9);
  assert.equal(carryRoomFor(sim, makeItem(sim, 'nails', { qty: 50 })), 10);
});

test('taking off a bag that puts you over 150% keeps what you hold but you cannot add more', async () => {
  const sim = await bare();
  const pack = makeItem(sim, 'backpack'); pack.slot = 'back'; sim.player.inv.push(pack);
  carryNails(sim, 20);
  assert.equal(loadInfo(sim).index, 1, '20.8 kg of 18: heavy');
  delete pack.slot;
  const info = loadInfo(sim);
  assert.equal(info.index, 3); assert.equal(info.canPickUp, false);
  assert.ok(sim.player.inv.some((i) => i.id === 'nails'), 'nothing was dropped');
  const floor = floorAt(sim, Math.floor(sim.player.x), Math.floor(sim.player.y));
  floor.items.push(Object.assign(makeItem(sim, 'photo'), { x: sim.player.x, y: sim.player.y, rot: 0 }));
  const r = moveItem(sim, floor.id, 'inv', floor.items[0].uid);
  assert.equal(r.ok, false); assert.equal(r.reason, 'overloaded');
});

test('moving and taking all never lose or copy an item, and stop at what fits', async () => {
  const sim = await bare();
  const kitchen = [...sim.containers.values()].filter((c) => c.roomLocal === 'kitchen');
  for (const c of kitchen) markSearched(sim, c);
  const fridge = kitchen.find((c) => c.kind === 'fridge');
  teleportPlayer(sim, fridge.x, fridge.box[3] + 0.5);
  const near = kitchen.filter((c) => c.items.length).map((c) => c.id);
  const floor = floorAt(sim, Math.floor(sim.player.x), Math.floor(sim.player.y)).id;
  const places = ['inv', floor, ...near.filter((id) => require_reach(sim, id))];
  const lists = () => places.map((id) => (id === 'inv' ? sim.player.inv : getContainer(sim, id).items));
  const before = countItems(lists());
  const rng = createRng('moves');
  let moved = 0;
  for (let i = 0; i < 2000; i++) {
    const from = pick(rng, places), to = pick(rng, places);
    const list = from === 'inv' ? sim.player.inv : getContainer(sim, from).items;
    if (!list.length) continue;
    const it = pick(rng, list);
    const r = moveItem(sim, from, to, it.uid, int(rng, 1, it.qty));
    if (r.ok) moved++;
    assert.deepEqual(countItems(lists()), before, 'after move ' + i);
  }
  assert.ok(moved > 300, 'plenty of moves happened: ' + moved);
  // Take all: moves what fits and reports the rest.
  sim.player.inv = sim.player.inv.filter((i) => i.slot);
  carryNails(sim, 17.5);
  const box = fridge;
  box.items.length = 0;
  box.items.push(makeItem(sim, 'apple'), makeItem(sim, 'sheet_metal'));
  const res = takeAll(sim, box.id);
  assert.equal(res.moved, 1, 'the apple fits');
  assert.ok(res.left.some((l) => l.id === 'sheet_metal'), 'the sheet of iron is left behind');
  assert.ok(box.items.some((i) => i.id === 'sheet_metal'));
  assert.ok(loadInfo(sim).ratio <= 1.5 + 1e-9);
});

test('worn clothes and bags must be taken off before they can be put down', async () => {
  const sim = await bare();
  const floor = floorAt(sim, Math.floor(sim.player.x), Math.floor(sim.player.y));
  const shirt = sim.player.inv.find((i) => i.id === 'work_shirt');
  const r = moveItem(sim, 'inv', floor.id, shirt.uid);
  assert.equal(r.reason, 'takeOffFirst');
  assert.ok(sim.player.inv.includes(shirt));
});

function require_reach(sim, id) {
  const c = getContainer(sim, id);
  return c && Math.hypot(c.x - sim.player.x, c.y - sim.player.y) < 1.6 + 1;
}

test('Take all takes what fits (part of a stack if need be) and says what was left', async () => {
  const { createSim: cs, stepSim, emptyInput } = await import('../src/systems/sim.js');
  const sim = cs(await loadData(), { seed: 'takeall', zombies: 0 });
  const fridge = [...sim.containers.values()].find((c) => c.kind === 'fridge');
  teleportPlayer(sim, fridge.x, fridge.box[3] + 0.5);
  markSearched(sim, fridge);
  fridge.items.length = 0;
  fridge.items.push(makeItem(sim, 'tinned_beans', { qty: 10 }), makeItem(sim, 'jerry_water'));
  carryNails(sim, 15);
  const lines = [];
  sim.bus.on('message', (m) => lines.push(m.text));
  stepSim(sim, { ...emptyInput(), commands: [{ do: 'takeAll', from: fridge.id }] }, 1 / 30);
  assert.ok(lines.some((l) => l.includes('Left behind') && l.includes('jerry can of water') && l.includes('tinned beans')), lines.join(' | '));
  for (let i = 0; i < 30 * 12; i++) stepSim(sim, emptyInput(), 1 / 30);
  assert.equal(sim.player.inv.filter((i) => i.id === 'tinned_beans').reduce((n, i) => n + i.qty, 0), 7, '3 kg of room: 7 tins fit, 3 stay');
  assert.ok(fridge.items.some((i) => i.id === 'jerry_water'));
  assert.ok(Math.abs(loadInfo(sim).kg - 17.8) < 1e-6);
});
