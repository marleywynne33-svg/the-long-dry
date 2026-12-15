// Items (Milestone 3, B): the 93-item catalogue, icons, and instances that never lose or copy.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { itemIndex, itemDef, makeItem, addToList, takeFromList, unitWeight, stackWeight, countItems, stateWord } from '../src/entities/items.js';
import { ICONS, hasIcon, paintIcon, iconVariant } from '../src/render/icons.js';
import { BoundsContext } from '../src/render/boundsctx.js';

// Weights from MILESTONE3.md, word for word.
const BRIEF = {
  food: 'Tinned beans 0.4, Tinned fruit 0.4, Tinned soup 0.4, Tinned corned beef 0.35, Bread 0.4, Frozen snags 0.5, Meat pie 0.25, Biscuits 0.2, Instant noodles 0.1, Rice 1, Pasta 0.5, Flour 1, Apple 0.2, Potatoes 1, Onion 0.15, Eggs 0.35, Cheese 0.25, Jam 0.4, Yeast spread 0.3, Muesli bar 0.05, Chocolate 0.1, Jerky 0.1',
  drink: 'Water bottle 0.6, Soft drink 0.6, Cordial 1, Long-life milk 1, Beer 0.4, Instant coffee 0.2, Tea bags 0.1, Jerry can of water 10',
  medical: 'Bandage 0.05, Rag 0.05, Antiseptic 0.2, Painkillers 0.05, Antibiotics 0.05, Suture kit 0.15, Splint 0.3, Adhesive strips 0.05',
  weapon: 'Cricket bat 1.2, Fence picket 0.9, Hammer 0.8, Crowbar 2, Axe 2.5, Shovel 2.2, Steel pipe 1.8, Kitchen knife 0.3, Machete 0.9',
  tool: 'Can opener 0.1, Torch 0.5, Batteries 0.1, Radio 0.8, Lighter 0.05, Matches 0.05, Saw 0.8, Screwdriver 0.2, Pliers 0.3, Wrench 0.6, Scissors 0.1, Sewing kit 0.15',
  material: 'Plank 1.5, Nails 0.01, Sheet metal 4, Tarp 1.5, Rope 1, Duct tape 0.3, Wire 0.5, Glue 0.1, Fuel can 5',
  container: 'Fanny pack 0.2, Backpack 0.8, Duffel bag 1, Shopping bag 0.05',
  clothing: 'Wide-brim hat 0.15, Singlet 0.1, Work shirt 0.3, Jumper 0.6, Jeans 0.7, Work shorts 0.4, Boots 1.4, Thongs 0.3, Leather jacket 1.8, Work gloves 0.2',
  other: 'Newspaper 0.2, Deck of cards 0.1, Seeds 0.05, Fishing line 0.1, Fishing hooks 0.02, Cigarettes 0.05, Photo 0.01, Keys 0.1, Empty bottle 0.3, Empty can 0.05',
};
const BRANDS = /vegemite|coke|coca|pepsi|milo|arnott|tim ?tam|\bweet|bunnings|esky|bundaberg|vb\b|xxxx|cottee|sanitarium|maggi|nutri|band-?aid|panadol|zippo|bic\b|stanley|akubra|rm williams|bonds|holden|ford/i;

test('the catalogue holds the 92 items of the Milestone 3 brief, the eight handbooks and the five things Milestone 6 lets you make and the generator', async () => {
  const data = await loadData();
  const items = data.files.items.items;
  // Milestone 6 replaced the one generic skill book with eight handbooks (data/skills.json) and added what can be crafted: four weapons and a tripwire.
  assert.equal(items.length, 92 + data.files.skills.books.length + 5 + 1);
  const byName = new Map(items.map((i) => [i.name, i]));
  // Milestone 6: a fuel can now holds 5 L (it was 20), so it weighs 4.5 kg full.
  const CHANGED = { 'Fuel can': 4.5 };
  let n = 0;
  for (const [cat, list] of Object.entries(BRIEF)) {
    for (const part of list.split(', ')) {
      const m = /^(.*) ([\d.]+)$/.exec(part);
      const it = byName.get(m[1]);
      assert.ok(it, 'missing ' + m[1]);
      assert.equal(it.weight, CHANGED[m[1]] ?? Number(m[2]), m[1] + ' weight');
      assert.equal(it.category, cat, m[1] + ' category');
      n++;
    }
  }
  assert.equal(n, 92);
  assert.equal(new Set(items.map((i) => i.id)).size, items.length, 'ids are unique');
});

test('every item has valid data: fields, stack limits, uses, spoil, tags, sprite, no brand names', async () => {
  const data = await loadData();
  const cats = new Set(data.files.items.categories.map((c) => c.id));
  const combat = data.files.combat;
  const slots = new Set(['head', 'torso', 'legs', 'feet', 'hands', 'back', 'belt', 'main', 'off']);
  for (const it of data.files.items.items) {
    const where = it.id + ': ';
    assert.match(it.id, /^[a-z0-9_]+$/, where + 'id');
    assert.ok(typeof it.name === 'string' && it.name.length > 1, where + 'name');
    assert.ok(!BRANDS.test(it.name) && !BRANDS.test(it.about || ''), where + 'no brand names');
    assert.ok(cats.has(it.category), where + 'category');
    assert.ok(it.weight > 0, where + 'weight');
    assert.ok(it.condition >= 0 && it.condition <= 100, where + 'condition');
    assert.ok(Number.isInteger(it.uses) && it.uses >= 1, where + 'uses');
    assert.ok(it.spoil === null || it.spoil > 0, where + 'spoil');
    assert.ok(Array.isArray(it.tags), where + 'tags');
    assert.equal(it.sprite, 'icon:' + it.id, where + 'sprite');
    assert.ok(typeof it.about === 'string' && it.about.length > 3, where + 'description');
    // Stack: nails 100, planks 10 (Milestone 6: you carry a stack of them), small food and medical 10, everything else 1.
    const want = it.id === 'nails' ? 100 : it.id === 'plank' ? 10 : (it.category === 'food' && it.weight <= 0.5) || it.category === 'medical' ? 10 : 1;
    assert.equal(it.stack, want, where + 'stack limit');
    if (it.category === 'food' || it.category === 'drink') {
      // MILESTONE4.md: what one item (food) or one serve (drink) does to hunger and thirst.
      assert.ok(Number.isFinite(it.hunger) && Number.isFinite(it.thirst), where + 'hunger and thirst values');
    }
    if (it.empty) assert.ok(itemIndex(data).has(it.empty), where + 'empty leaves a real item');
    if (it.shell !== undefined) assert.ok(it.shell >= 0 && it.shell < it.weight, where + 'shell');
    if (it.weapon) { assert.ok(combat.weapons[it.weapon], where + 'weapon'); assert.ok(combat.attacks[combat.weapons[it.weapon].attack], where + 'attack'); }
    for (const s of it.slot || []) assert.ok(slots.has(s), where + 'slot ' + s);
  }
  const bag = (id) => itemDef(data, id);
  assert.deepEqual([bag('fanny_pack').bag, bag('shopping_bag').bag, bag('backpack').bag, bag('duffel_bag').bag], [1, 3, 6, 8]);
  assert.deepEqual([bag('fanny_pack').slot, bag('shopping_bag').slot, bag('backpack').slot, bag('duffel_bag').slot], [['belt'], ['off'], ['back'], ['back']]);
  for (const id of ['water_bottle', 'soft_drink', 'cordial']) { assert.equal(bag(id).uses, 3, id + ' has 3 serves'); assert.equal(bag(id).empty, 'empty_bottle'); }
  for (const id of ['tinned_beans', 'tinned_fruit', 'tinned_soup', 'corned_beef']) { assert.ok(bag(id).tags.includes('tin')); assert.equal(bag(id).empty, 'empty_can'); }
});

test('the seven new weapons carry the numbers in the brief', async () => {
  const data = await loadData();
  const A = data.files.combat.attacks;
  const want = {
    hammer: [[14, 20], 1.0, 60, 0.2, 0.35, 6, 0.3, 0.15, 1, 80], crowbar: [[20, 28], 1.3, 80, 0.3, 0.5, 11, 0.6, 0.25, 2, 200],
    axe: [[32, 45], 1.4, 80, 0.45, 0.65, 14, 0.5, 0.3, 2, 70], shovel: [[18, 26], 1.6, 100, 0.35, 0.55, 12, 0.9, 0.35, 3, 60],
    pipe: [[16, 24], 1.4, 90, 0.25, 0.45, 9, 0.5, 0.2, 2, 90], knife: [[10, 16], 0.8, 40, 0.12, 0.25, 3, 0, 0, 1, 25],
    machete: [[24, 34], 1.1, 70, 0.2, 0.4, 8, 0.2, 0.1, 1, 60],
  };
  for (const [k, v] of Object.entries(want)) {
    const a = A[k];
    assert.deepEqual([a.damage, a.reach, a.arc, a.windup, a.recover, a.stamina, a.knockback, a.knockdown, a.targets, a.breaksAfter], v, k);
  }
  // The old ones keep their numbers.
  assert.deepEqual(A.bat.damage, [22, 30]); assert.equal(A.bat.breaksAfter, 40);
  assert.deepEqual(A.picket.damage, [12, 18]); assert.equal(A.picket.breaksAfter, 15);
});

test('every item has its own icon, drawn inside its square, in every state', async () => {
  const data = await loadData();
  for (const it of data.files.items.items) {
    assert.ok(hasIcon(it.id), it.id + ' has an icon');
    for (const variant of [{}, { open: true }, { level: 1 / 3 }]) {
      const b = new BoundsContext();
      paintIcon(/** @type {any} */ (b), it.id, variant);
      // Raw path extents (bounds() pads every side by the widest line in the drawing).
      const x0 = b.x0, y0 = b.y0, x1 = b.x1, y1 = b.y1;
      assert.ok(x0 >= -1 && y0 >= -1 && x1 <= 33 && y1 <= 33, `${it.id} icon stays in its square (${[x0, y0, x1, y1].map((v) => v.toFixed(1))})`);
      assert.ok(x1 - x0 > 8 && y1 - y0 > 8, it.id + ' icon is not tiny');
    }
  }
  assert.equal(Object.keys(ICONS).length, data.files.items.items.length, 'one drawing per item, no strays');
  const tin = itemDef(data, 'tinned_beans');
  assert.equal(iconVariant(tin, { open: true }).open, true);
  assert.equal(iconVariant(itemDef(data, 'water_bottle'), { uses: 1 }).level, 1 / 3);
});

test('instances stack only when alike, split and merge without losing or copying anything', async () => {
  const data = await loadData();
  const sim = { data, nextUid: 0 };
  const list = [];
  addToList(data, list, makeItem(sim, 'tinned_beans', { qty: 7 }));
  addToList(data, list, makeItem(sim, 'tinned_beans', { qty: 6 }));
  assert.deepEqual(list.map((s) => s.qty), [10, 3], 'tops up to the limit of 10, then starts a new stack');
  addToList(data, list, makeItem(sim, 'tinned_beans', { qty: 2, open: true }));
  assert.equal(list.length, 3, 'an opened tin does not join sealed ones');
  addToList(data, list, makeItem(sim, 'cricket_bat'));
  addToList(data, list, makeItem(sim, 'cricket_bat'));
  assert.equal(list.filter((s) => s.id === 'cricket_bat').length, 2, 'bats do not stack');
  const nails = []; addToList(data, nails, makeItem(sim, 'nails', { qty: 100 })); addToList(data, nails, makeItem(sim, 'nails', { qty: 40 }));
  assert.deepEqual(nails.map((s) => s.qty), [100, 40]);
  const before = countItems([list]);
  const part = takeFromList(sim, list, list[0].uid, 4);
  assert.equal(part.qty, 4); assert.notEqual(part.uid, list[0].uid);
  assert.deepEqual(countItems([list, [part]]), before, 'splitting keeps the count');
  addToList(data, list, part);
  assert.deepEqual(countItems([list]), before, 'merging back keeps the count');
  assert.equal(takeFromList(sim, list, 99999), null, 'taking something not there gives nothing');
  const whole = takeFromList(sim, list, list[0].uid);
  assert.ok(whole && !list.includes(whole));
});

test('weights: a stack weighs its parts, drinks get lighter as they are drunk', async () => {
  const data = await loadData();
  const sim = { data, nextUid: 0 };
  assert.ok(Math.abs(stackWeight(data, makeItem(sim, 'tinned_beans', { qty: 4 })) - 1.6) < 1e-9);
  const w = itemDef(data, 'water_bottle');
  assert.equal(unitWeight(w, { uses: 3 }), 0.6);
  assert.ok(Math.abs(unitWeight(w, { uses: 0 }) - 0.3) < 1e-9, 'an empty bottle weighs what an Empty bottle weighs');
  assert.ok(Math.abs(unitWeight(w, { uses: 2 }) - 0.5) < 1e-9);
  // Food is eaten whole since Milestone 4; a part-drunk carton of milk weighs less.
  assert.ok(unitWeight(itemDef(data, 'long_life_milk'), { uses: 2 }) < 1, 'half a carton weighs less');
  assert.equal(unitWeight(itemDef(data, 'matches'), { uses: 3 }), 0.05, 'a box of matches does not');
  const words = data.files.text.inventory.state;
  assert.equal(stateWord(data, makeItem(sim, 'tinned_beans'), words), 'Sealed');
  assert.equal(stateWord(data, makeItem(sim, 'water_bottle'), words), 'Full');
  assert.equal(stateWord(data, makeItem(sim, 'water_bottle', { uses: 2 }), words), '2 of 3');
  assert.equal(stateWord(data, makeItem(sim, 'torch', { charge: 180 }), words), '50%');
  assert.equal(stateWord(data, makeItem(sim, 'hammer', { cond: 50 }), words), 'Worn');
  assert.equal(stateWord(data, { ...makeItem(sim, 'backpack'), slot: 'back' }, words), 'Worn: back');
});
