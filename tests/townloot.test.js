// Loot across the town (Milestone 5, F): the sixteen new tables, the guarantees at every scarcity over
// 200 seeds, no firearms, food ageing from the start of the game, and a bed or couch in every house.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { createSim } from '../src/systems/sim.js';
import { rollLoot, tableFor } from '../src/systems/loot.js';
import { itemDef } from '../src/entities/items.js';

const data = await loadData();
const town = createSim(data, { seed: 'townloot', scenario: 'new_town', zombies: 0 });
const rolled = (sim, c) => rollLoot(sim, c);
const inBuilding = (sim, id) => [...sim.containers.values()].filter((c) => c.buildingId === id);
const count = (items, id) => items.filter((i) => i.id === id).reduce((n, i) => n + i.qty, 0);

test('the sixteen new tables exist and every room type in a template reaches a table', () => {
  const L = data.files.loot;
  for (const t of ['pub', 'servo', 'supermarket', 'pharmacy', 'clinic', 'police', 'school', 'hardware', 'farmstore', 'house', 'farm', 'silo', 'shed', 'caravan', 'clubrooms', 'tip']) {
    assert.ok(L.tables[t] && L.tables[t].length > 5, t + ' has a table');
  }
  for (const c of town.containers.values()) {
    if (c.kind === 'body' || c.kind === 'floor') continue;
    assert.ok(L.tables[tableFor(town, c)], c.id + ' (' + c.roomType + ') has a table');
  }
  // Every table entry names a real item, and no table has a firearm or ammunition.
  const ids = new Set(data.files.items.items.map((i) => i.id));
  for (const [t, es] of Object.entries(L.tables)) for (const e of es) {
    assert.ok(ids.has(e.item), t + ': ' + e.item);
    assert.ok(!/gun|rifle|pistol|shotgun|ammo|bullet|cartridge/.test(e.item), 'no firearms: ' + e.item);
  }
});

test('contents suit the place: the chemist has medicine, the hardware tools, the supermarket food', () => {
  const sum = (b, pred) => { let n = 0; for (const c of inBuilding(town, b)) for (const i of rolled(town, c)) if (pred(itemDef(data, i.id))) n += i.qty; return n; };
  assert.ok(sum('chemist', (d) => d.category === 'medical') > 10);
  assert.ok(sum('foodmart', (d) => d.category === 'food') > 50);
  assert.ok(sum('hardware', (d) => d.category === 'material' || d.tags.includes('tool')) > 10);
  assert.equal(sum('chemist', (d) => d.category === 'weapon'), 0);
  assert.equal(sum('foodmart', (d) => d.category === 'weapon'), 0);
});

test('guarantees hold at every scarcity over 200 seeds', () => {
  const sim = createSim(data, { seed: 'g', scenario: 'new_town', zombies: 0 });
  const houses = sim.world.buildings.filter((b) => /^house_\d+$/.test(b.id)).map((b) => b.id);
  const farmhouses = sim.world.buildings.filter((b) => /^[a-z]+_house$/.test(b.id)).map((b) => b.id);
  assert.equal(houses.length, 30);
  assert.equal(farmhouses.length, 7);
  const groups = new Map([...houses, ...farmhouses, 'chemist', 'clinic', 'hardware', 'foodmart', 'police', 'school'].map((b) => [b, inBuilding(sim, b)]));
  for (let s = 0; s < 200; s++) {
    for (const level of ['scarce', 'normal', 'plentiful']) {
      sim.seedText = 'seed' + s; sim.opts.loot = level;
      const all = (ids) => ids.flatMap((b) => groups.get(b).flatMap((c) => rolled(sim, c)));
      const med = all(['chemist', 'clinic']);
      assert.ok(count(med, 'antibiotics') >= 2, `seed ${s} ${level}: antibiotics ${count(med, 'antibiotics')}`);
      assert.ok(count(med, 'bandage') >= 5, `seed ${s} ${level}: bandages ${count(med, 'bandage')}`);
      const hw = all(['hardware']);
      assert.ok(count(hw, 'crowbar') >= 1 && count(hw, 'axe') >= 1, `seed ${s} ${level}: crowbar and axe`);
      // Milestone 6: a Carpentry Book One in the hardware store and another in the school.
      assert.ok(count(hw, 'book_carpentry_1') >= 1, `seed ${s} ${level}: Carpentry book in the hardware store`);
      assert.ok(count(all(['school']), 'book_carpentry_1') >= 1, `seed ${s} ${level}: Carpentry book in the school`);
      const bags = all(['foodmart', 'police']);
      assert.ok(count(bags, 'backpack') + count(bags, 'duffel_bag') >= 2, `seed ${s} ${level}: bags`);
      for (const list of [houses, farmhouses]) {
        const withOpener = list.filter((b) => groups.get(b).some((c) => count(rolled(sim, c), 'can_opener') > 0)).length;
        assert.ok(withOpener >= Math.ceil(list.length / 2), `seed ${s} ${level}: can openers in ${withOpener} of ${list.length}`);
      }
    }
  }
});

test('which houses get a can opener changes from seed to seed', () => {
  const sim = createSim(data, { seed: 'g', scenario: 'new_town', zombies: 0 });
  const kitchens = sim.world.buildings.filter((b) => /^house_\d+$/.test(b.id)).map((b) => [b.id, inBuilding(sim, b.id).filter((c) => c.roomLocal === 'kitchen')]);
  const who = (seed) => { sim.seedText = seed; return kitchens.filter(([, cs]) => cs.some((c) => count(rolled(sim, c), 'can_opener') > 0)).map(([id]) => id).join(); };
  assert.notEqual(who('a'), who('b'));
  assert.equal(who('a'), who('a'));
});

test('every house has a bed or a couch', () => {
  const w = town.world;
  for (const b of w.buildings.filter((q) => /^house_\d+$/.test(q.id) || /^[a-z]+_house$/.test(q.id))) {
    const has = w.furniture.some((f) => f.building === b.index && /^(bed_|couch)/.test(f.type));
    assert.ok(has, b.id + ' has a bed or couch');
  }
});

test('food ages from the start of the game, not from the first search (a powered fridge five times slower)', () => {
  const sim = createSim(data, { seed: 'age', scenario: 'new_town', zombies: 0 });
  const spoiling = (c) => rolled(sim, c).filter((i) => itemDef(data, i.id).spoil);
  // Find a plain cupboard and a fridge in a house that hold food that spoils.
  let plain = null, cold = null;
  for (const c of sim.containers.values()) {
    if (!plain && c.kind === 'cupboard' && !c.cold && c.buildingId === 'foodmart') continue;
    if (!c.buildingId) continue;
    if (c.kind === 'fridge' && c.cold && !cold && spoiling(c).length) cold = c;
    if (['aisle', 'crate', 'display_fridge'].includes(c.kind) && !plain && spoiling(c).length) plain = c;
  }
  assert.ok(plain && cold, 'found a container of each kind');
  for (const [c, rate] of [[plain, 1], [cold, 1 / sim.data.files.illness.fridgeSlow]]) {
    const first = spoiling(c).map((i) => i.age);
    sim.clock.minutes += 60 * 50;
    const later = spoiling(c).map((i) => i.age);
    sim.clock.minutes -= 60 * 50;
    assert.equal(first.length, later.length);
    first.forEach((a, k) => assert.ok(Math.abs(later[k] - a - 50 * rate) < 1e-6, `${c.id}: ${later[k]} - ${a} should be ${50 * rate}`));
  }
});

test('every house has what the brief lists: a kitchen with bench, sink, stove, fridge, table and chairs; a lounge; a bath and toilet; a bed', () => {
  const w = town.world;
  for (const b of w.buildings.filter((q) => /^house_\d+$/.test(q.id) || /^[a-z]+_house$/.test(q.id) || q.id === 'house')) {
    const here = w.furniture.filter((f) => f.building === b.index).map((f) => f.type);
    const has = (...types) => types.every((t) => here.includes(t));
    assert.ok(has('counter_sink', 'stove', 'fridge', 'dining_table', 'chair') && (here.includes('counter') || b.id === 'house'), b.id + ' kitchen: ' + here.filter((t) => /counter|sink|stove|fridge|table|chair/.test(t)).join(' '));
    assert.ok(has('couch_3', 'coffee_table', 'tv_unit'), b.id + ' lounge');
    assert.ok(has('bath', 'toilet'), b.id + ' bathroom');
    assert.ok(here.some((t) => /^bed_/.test(t)) && has('wardrobe'), b.id + ' bedroom');
  }
});

test('every building has at least one door that is not locked, so it can be entered without a crowbar', () => {
  const w = town.world;
  for (const b of w.buildings) {
    const doors = w.doors.filter((d) => d.kind === 'door' && d.x >= b.x && d.x <= b.x + b.w && d.y >= b.y && d.y <= b.y + b.h);
    const outside = doors.filter((d) => {
      const tx = d.side === 'N' ? d.x : d.x - 1, ty = d.side === 'N' ? d.y - 1 : d.y;
      const a = w.levels[0].room[ty * w.width + tx], c = w.levels[0].room[d.y * w.width + d.x];
      const inA = a >= 0 && !w.rooms[a].outdoor, inC = c >= 0 && !w.rooms[c].outdoor;
      return inA !== inC;
    });
    if (!outside.length) continue;
    assert.ok(outside.some((d) => !d.locked), b.id + ' has only locked doors to the outside');
  }
});
