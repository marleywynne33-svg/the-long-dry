// Containers and loot (Milestone 3, C): every container, same seed = same loot in any order,
// guarantees at every scarcity, capacity, persistence and reach.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { createSim, teleportPlayer } from '../src/systems/sim.js';
import { getContainer, ensureContents, markSearched, inReach, containerWeight } from '../src/systems/containers.js';
import { itemDef, listWeight } from '../src/entities/items.js';
import { getState } from '../src/core/random.js';

const contents = (c) => c.items.map((i) => [i.id, i.qty, i.cond, i.uses, i.charge ?? null].join(':')).sort().join('|');
const find = (sim, pred) => [...sim.containers.values()].filter(pred);

test('every cupboard, drawer unit, fridge, wardrobe, shelf, workbench, drum, bin and the letterbox is a container', async () => {
  const sim = createSim(await loadData(), { seed: 'loot', zombies: 0 });
  const kinds = {};
  for (const c of sim.containers.values()) kinds[c.kind] = (kinds[c.kind] || 0) + 1;
  // House: 3 bedside tables, dresser, desk and hall table; 5 kitchen counters, sink, pantry, TV cabinet, vanity, laundry tub;
  // fridge; 2 wardrobes; bookshelf + 2 laundry shelves + 3 shed shelves; workbench; 2 drums; 2 bins; letterbox.
  assert.deepEqual(kinds, { drawer: 6, cupboard: 10, fridge: 1, wardrobe: 2, shelf: 6, workbench: 1, drum: 2, bin: 2, letterbox: 1 });
  const cap = sim.data.files.loot.kinds;
  assert.deepEqual([cap.drawer, cap.cupboard, cap.fridge, cap.wardrobe, cap.shelf, cap.workbench, cap.drum, cap.bin, cap.letterbox].map((k) => k.capacity), [8, 20, 30, 30, 15, 25, 30, 40, 2]);
  for (const c of sim.containers.values()) assert.equal(c.searched, false, c.id + ' starts unsearched');
  // Stoves, beds and chairs are not containers.
  assert.ok(!find(sim, (c) => ['stove', 'bed_double', 'chair', 'couch_3'].includes(c.furnType)).length);
});

test('the same seed and container give the same loot in any search order, and searching touches no other randomness', async () => {
  const data = await loadData();
  const a = createSim(data, { seed: 'order', zombies: 0 }), b = createSim(data, { seed: 'order', zombies: 0 });
  const ids = [...a.containers.keys()];
  const rngBefore = getState(a.rng).join();
  for (const id of ids) markSearched(a, a.containers.get(id));
  assert.equal(getState(a.rng).join(), rngBefore, 'loot does not draw from the simulation\'s random numbers');
  for (const id of ids.slice().reverse()) markSearched(b, b.containers.get(id));
  for (const id of ids) assert.equal(contents(a.containers.get(id)), contents(b.containers.get(id)), id);
  // A different seed gives different loot somewhere.
  const c = createSim(data, { seed: 'other', zombies: 0 });
  for (const id of ids) markSearched(c, c.containers.get(id));
  assert.ok(ids.some((id) => contents(a.containers.get(id)) !== contents(c.containers.get(id))));
});

test('guarantees hold across 1000 seeds at every scarcity; counts, capacity and places make sense', async () => {
  const data = await loadData();
  const sim = createSim(data, { seed: 'g', zombies: 0 });
  const D = (id) => itemDef(data, id);
  const tins = ['tinned_beans', 'tinned_fruit', 'tinned_soup', 'corned_beef'];
  const totals = {};
  for (const level of ['plentiful', 'normal', 'scarce']) {
    sim.opts.loot = level;
    let empty = 0, plain = 0, things = 0;
    for (let s = 0; s < 1000; s++) {
      sim.seedText = 'seed-' + s;
      for (const c of sim.containers.values()) { c.rolled = false; c.searched = false; ensureContents(sim, c); }
      const inRoom = (room) => find(sim, (c) => c.roomLocal === room).flatMap((c) => c.items);
      const kitchen = inRoom('kitchen');
      assert.ok(kitchen.filter((i) => i.id === 'water_bottle' && i.uses === 3).length >= 3, `seed ${s} ${level}: 3 full water bottles`);
      assert.ok(kitchen.filter((i) => tins.includes(i.id)).reduce((n, i) => n + i.qty, 0) >= 2, `seed ${s} ${level}: 2 tins`);
      assert.ok(kitchen.some((i) => i.id === 'can_opener'), `seed ${s} ${level}: can opener`);
      assert.ok(inRoom('bedroom2').some((i) => i.id === 'backpack'), `seed ${s} ${level}: backpack in the small bedroom`);
      const laundry = inRoom('laundry');
      assert.ok(laundry.some((i) => i.id === 'torch' && i.charge === D('torch').charge), `seed ${s} ${level}: a charged torch`);
      assert.ok(laundry.some((i) => i.id === 'batteries'), `seed ${s} ${level}: batteries`);
      for (const c of sim.containers.values()) {
        assert.ok(c.items.length <= (level === 'plentiful' ? 8 : 5), c.id + ' holds 0 to 5 items (8 when plentiful)');
        assert.ok(containerWeight(sim, c) <= c.capacity + 1e-9, c.id + ' within capacity');
        for (const it of c.items) {
          const d = D(it.id);
          if (c.kind === 'fridge') assert.ok(d.category === 'food' || d.category === 'drink', 'fridge: ' + it.id);
          if (c.kind === 'wardrobe') assert.ok(['clothing', 'container'].includes(d.category), 'wardrobe: ' + it.id);
          if (c.kind === 'letterbox') assert.ok(d.weight <= 0.5, 'letterbox: ' + it.id);
          assert.ok(it.qty >= 1 && it.qty <= d.stack, 'stack sizes');
          things += it.qty;
        }
        if (!['f:', 'p:'].some((p) => c.id.startsWith(p))) continue;
        if (c.items.length === 0) empty++;
        plain++;
      }
    }
    totals[level] = things;
    if (level === 'normal') assert.ok(empty / plain > 0.15 && empty / plain < 0.26, 'about 1 in 5 empty: ' + (empty / plain).toFixed(3));
  }
  assert.ok(totals.scarce < totals.normal && totals.normal < totals.plentiful, JSON.stringify(totals));
  // Leaving out the guaranteed things (nine in the house, and the Pryor shed's hammer, 40 nails and 6 planks), scarce is about half of normal and plentiful about 1.5 times
  // (MILESTONE4.md: a plentiful container holds up to 8 stacks, so the extra really fits).
  const extra = (lv) => totals[lv] / 1000 - 9 - 47;
  assert.ok(Math.abs(extra('scarce') / extra('normal') - 0.5) < 0.08, 'scarce halves: ' + (extra('scarce') / extra('normal')).toFixed(2));
  assert.ok(Math.abs(extra('plentiful') / extra('normal') - 1.5) < 0.1, 'plentiful is about 1.5 times: ' + (extra('plentiful') / extra('normal')).toFixed(2));
});

test('the bat stays on the verandah and the picket by the woodpile', async () => {
  const sim = createSim(await loadData(), { seed: 'start', zombies: 0 });
  const bat = sim.items.find((i) => i.id === 'cricket_bat'), picket = sim.items.find((i) => i.id === 'fence_picket');
  assert.ok(bat && Math.hypot(bat.x - 65.4, bat.y - 64.15) < 0.01);
  assert.ok(picket && Math.hypot(picket.x - 68.3, picket.y - 45.2) < 0.01);
  assert.deepEqual(sim.player.inv.map((i) => [i.id, i.slot]), [['work_shirt', 'torso'], ['jeans', 'legs'], ['boots', 'feet']], 'starts with shirt, jeans and boots only');
});

test('a searched container stays exactly as left, bodies hold 0 to 2 small items', async () => {
  const data = await loadData();
  const sim = createSim(data, { seed: 'keep', scenario: 'm3_bodies', zombies: 0 });
  const fridge = find(sim, (c) => c.kind === 'fridge')[0];
  markSearched(sim, fridge);
  const kept = fridge.items.splice(1);
  markSearched(sim, fridge); ensureContents(sim, fridge);
  assert.equal(fridge.items.length, 1, 'searching again does not refill');
  fridge.items.push(...kept);
  for (const z of sim.zombies) {
    const c = getContainer(sim, 'z:' + z.id);
    markSearched(sim, c);
    assert.ok(c.items.length <= 2);
    for (const it of c.items) assert.ok(itemDef(data, it.id).weight <= 0.2, 'small: ' + it.id);
  }
  assert.equal(getContainer(sim, 'z:999'), null);
});

test('reach: within 1.6 m, nothing solid or glass between; fences do not stop it', async () => {
  const sim = createSim(await loadData(), { seed: 'reach', zombies: 0 });
  const fridge = find(sim, (c) => c.kind === 'fridge')[0];
  const [x0, y0, x1, y1] = fridge.box;
  teleportPlayer(sim, (x0 + x1) / 2, y1 + 0.5);
  assert.ok(inReach(sim, fridge), 'in front of the fridge');
  teleportPlayer(sim, (x0 + x1) / 2, y1 + 1.7);
  assert.ok(!inReach(sim, fridge), '1.7 m away');
  teleportPlayer(sim, (x0 + x1) / 2, y0 - 0.6);
  assert.ok(!inReach(sim, fridge), 'through the back wall');
  const box = find(sim, (c) => c.kind === 'letterbox')[0];
  teleportPlayer(sim, box.x, box.box[1] - 1.2);
  assert.ok(sim.player.y < 74, 'inside the front fence');
  assert.ok(inReach(sim, box), 'over the front fence');
  const wardrobe = find(sim, (c) => c.roomLocal === 'bedroom2' && c.kind === 'wardrobe')[0];
  teleportPlayer(sim, wardrobe.x, wardrobe.box[1] - 0.4);
  assert.ok(inReach(sim, wardrobe), 'in front of the wardrobe');
  teleportPlayer(sim, wardrobe.x, wardrobe.box[3] + 0.4);
  assert.ok(!inReach(sim, wardrobe), 'not from the next room, through the wall behind it');
  assert.ok(listWeight(sim.data, []) === 0);
});

test('the debug loot report: guaranteed things in every run, and the game is left as it was', async () => {
  const { lootTotals, lootReportText } = await import('../src/debug/lootreport.js');
  const sim = createSim(await loadData(), { seed: 'report', zombies: 0 });
  const uid = sim.nextUid, seed = sim.seedText;
  for (const level of ['plentiful', 'normal', 'scarce']) {
    const r = lootTotals(sim, 200, level);
    const row = (id) => r.rows.find((x) => x.id === id);
    for (const id of ['water_bottle', 'can_opener', 'backpack', 'torch', 'batteries']) assert.equal(row(id).runsWithAny, 1, `${level}: ${id} in every run`);
    if (level === 'normal') assert.ok(r.emptyShare > 0.1 && r.emptyShare < 0.3, 'about a fifth empty');
    assert.ok(lootReportText(r).includes('Water bottle'));
  }
  assert.equal(sim.nextUid, uid); assert.equal(sim.seedText, seed);
  for (const c of sim.containers.values()) assert.equal(c.searched, false);
});
