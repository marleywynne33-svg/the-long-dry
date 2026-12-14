// Eating, drinking, bags and clothes (Milestone 3, F): can opening, serves and empties.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { createSim, stepSim, emptyInput } from '../src/systems/sim.js';
import { makeItem, stackWeight, countItems } from '../src/entities/items.js';
import { carryLimit, carriedWeight } from '../src/systems/inventory.js';

const data = await loadData();
const DT = 1 / 30;
const fresh = () => createSim(data, { seed: 'eat', zombies: 0, scenario: 'kitchen' });
function run(sim, seconds) { for (let i = 0; i < Math.round(seconds / DT); i++) stepSim(sim, emptyInput(), DT); }
function send(sim, ...commands) { stepSim(sim, { ...emptyInput(), commands }, DT); }
const give = (sim, id, o) => { const it = makeItem(sim, id, o); sim.player.inv.push(it); return it; };
const has = (sim, id) => sim.player.inv.filter((i) => i.id === id).reduce((n, i) => n + i.qty, 0);

test('a tin needs an opener or a knife; with an opener it opens in 4 s and eating takes 4 s more', () => {
  const sim = fresh();
  const tin = give(sim, 'tinned_beans');
  const lines = [];
  sim.bus.on('message', (m) => lines.push(m.text));
  send(sim, { do: 'eat', uid: tin.uid });
  assert.equal(sim.player.queue.length, 0, 'nothing to open it with');
  assert.ok(lines.includes(data.files.text.inventory.why.noOpener));
  give(sim, 'can_opener');
  const ate = [];
  sim.bus.on('ate', (e) => ate.push(e));
  const hp = sim.player.health, st = sim.player.stamina;
  send(sim, { do: 'eat', uid: tin.uid });
  assert.deepEqual(sim.player.queue.map((a) => a.kind), ['openTin', 'eat']);
  run(sim, 3.9);
  assert.ok(sim.player.inv.some((i) => i.id === 'tinned_beans' && !i.open), 'still sealed at 3.9 s');
  run(sim, 0.2);
  assert.ok(sim.player.inv.some((i) => i.id === 'tinned_beans' && i.open), 'open at 4 s');
  run(sim, 4);
  assert.equal(has(sim, 'tinned_beans'), 0, 'eaten');
  assert.equal(has(sim, 'empty_can'), 1, 'leaves an empty can');
  assert.equal(ate.length, 1);
  // MILESTONE4.md: a tin of beans is -30 hunger and -5 thirst (it did nothing to needs in 0.3.0).
  assert.equal(ate[0].hunger, -30);
  assert.equal(sim.player.health, hp, 'eating does not touch condition');
  assert.ok(sim.player.stamina >= st, 'nor on stamina');
});

test('with only a knife a tin takes 8 s to open and makes 6 m of noise', () => {
  const sim = fresh();
  const tin = give(sim, 'tinned_soup');
  give(sim, 'kitchen_knife');
  send(sim, { do: 'openTin', uid: tin.uid });
  assert.ok(sim.noises.some((n) => n.kind === 'tinKnife' && n.radius === 6));
  run(sim, 7.8);
  assert.ok(!sim.player.inv.some((i) => i.id === 'tinned_soup' && i.open), 'not open at 7.8 s');
  run(sim, 0.3);
  assert.ok(sim.player.inv.some((i) => i.id === 'tinned_soup' && i.open), 'open by 8.1 s');
});

test('opening one tin from a stack leaves the rest sealed', () => {
  const sim = fresh();
  const tins = give(sim, 'corned_beef', { qty: 4 });
  give(sim, 'can_opener');
  send(sim, { do: 'openTin', uid: tins.uid });
  run(sim, 4.1);
  const sealed = sim.player.inv.filter((i) => i.id === 'corned_beef' && !i.open), open = sim.player.inv.filter((i) => i.id === 'corned_beef' && i.open);
  assert.equal(sealed.reduce((n, i) => n + i.qty, 0), 3);
  assert.equal(open.reduce((n, i) => n + i.qty, 0), 1);
});

test('water, soft drink and cordial have 3 serves of 2 s and leave an empty bottle; milk leaves nothing', () => {
  for (const id of ['water_bottle', 'soft_drink', 'cordial']) {
    const sim = fresh();
    const b = give(sim, id);
    const full = stackWeight(data, b);
    for (let serve = 1; serve <= 3; serve++) {
      send(sim, { do: 'drink', uid: b.uid });
      run(sim, 1.9);
      assert.equal(b.uses, 4 - serve, `${id}: serve ${serve} not done at 1.9 s`);
      run(sim, 0.15);
      if (serve < 3) { assert.equal(b.uses, 3 - serve); assert.ok(stackWeight(data, b) < full, 'lighter as it is drunk'); }
    }
    assert.equal(has(sim, id), 0, id + ' finished');
    assert.equal(has(sim, 'empty_bottle'), 1, id + ' leaves an empty bottle');
  }
  const sim = fresh();
  const milk = give(sim, 'long_life_milk');
  for (let i = 0; i < 4; i++) { send(sim, { do: 'drink', uid: milk.uid }); run(sim, 2.1); }
  assert.equal(has(sim, 'long_life_milk'), 0);
  assert.equal(has(sim, 'empty_bottle'), 0, 'a carton leaves nothing');
});

test('raw food, and coffee and tea, wait for later', () => {
  const sim = fresh();
  const rice = give(sim, 'rice'), tea = give(sim, 'tea_bags');
  send(sim, { do: 'eat', uid: rice.uid }); run(sim, 4.2);
  send(sim, { do: 'drink', uid: tea.uid }); run(sim, 2.2);
  // Food is now eaten whole (MILESTONE4.md values are per item): rice is still there, uneaten.
  assert.ok(sim.player.inv.includes(rice)); assert.equal(rice.uses, 1); assert.equal(tea.uses, 20);
});

test('bags: putting one on takes 1.5 s and raises the limit; one per slot; taking it off keeps what you hold', () => {
  const sim = fresh();
  const pack = give(sim, 'backpack'), duffel = give(sim, 'duffel_bag');
  send(sim, { do: 'equip', uid: pack.uid });
  run(sim, 1.4);
  assert.equal(carryLimit(sim), 12);
  run(sim, 0.15);
  assert.equal(pack.slot, 'back'); assert.equal(carryLimit(sim), 18);
  send(sim, { do: 'equip', uid: duffel.uid }); run(sim, 1.6);
  assert.equal(duffel.slot, 'back'); assert.equal(pack.slot, undefined, 'the backpack came off: one bag per slot');
  assert.equal(carryLimit(sim), 20);
  for (let i = 0; i < 18; i++) give(sim, 'plank');
  const kg = carriedWeight(sim), before = countItems([sim.player.inv]);
  send(sim, { do: 'unequip', uid: duffel.uid }); run(sim, 1.6);
  assert.equal(carryLimit(sim), 12);
  assert.ok(Math.abs(carriedWeight(sim) - kg) < 1e-9, 'the same weight carried');
  assert.deepEqual(countItems([sim.player.inv]), before, 'nothing dropped');
});

test('clothes: wearing takes 2 s and swaps what was in that slot (which then counts as carried)', () => {
  const sim = fresh();
  const jumper = give(sim, 'jumper');
  const shirt = sim.player.inv.find((i) => i.id === 'work_shirt');
  const kg = carriedWeight(sim);
  send(sim, { do: 'equip', uid: jumper.uid });
  run(sim, 1.9);
  assert.equal(jumper.slot, undefined);
  run(sim, 0.15);
  assert.equal(jumper.slot, 'torso'); assert.equal(shirt.slot, undefined);
  assert.ok(Math.abs(carriedWeight(sim) - (kg - 0.6 + 0.3)) < 1e-9, 'the shirt now counts, the jumper does not');
});
