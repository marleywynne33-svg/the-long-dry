// Food, water and spoilage (Milestone 4, C), and the brief's balance check.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { createSim, stepSim, emptyInput, teleportPlayer } from '../src/systems/sim.js';
import { stepNeeds } from '../src/systems/needs.js';
import { stepIllness } from '../src/systems/illness.js';
import { freshness, stepSpoil } from '../src/systems/spoil.js';
import { makeItem, itemDef } from '../src/entities/items.js';
import { markSearched } from '../src/systems/containers.js';
import { waterNearby, useWater } from '../src/systems/water.js';
import { eat, drink } from '../src/systems/useitems.js';

const data = await loadData();
const DT = 1 / 30;
const fresh = (scenario = 'inside') => createSim(data, { seed: 'food', zombies: 0, scenario });
const give = (sim, id, o) => { const it = makeItem(sim, id, o); sim.player.inv.push(it); return it; };

/** Run the needs alone, an hour at a time in 10 slices, holding the given needs where they are. */
function needHours(sim, hours, hold = {}) {
  for (let i = 0; i < hours * 10 && !sim.player.dead; i++) {
    for (const [k, v] of Object.entries(hold)) sim.player.needs[k] = v;
    sim.time += 6;
    stepNeeds(sim, 6);
  }
}

test('balance check: drinks and tins a day; dying of thirst in about 2 days, of hunger in about 5.7', () => {
  const N = data.files.needs.needs;
  assert.equal(N.thirst.rise * 24, 96);
  assert.ok(Math.abs((N.thirst.rise * 24) / 25 - 3.84) < 1e-9, 'about 3.8 drinks a day');
  assert.ok(Math.abs((N.thirst.rise * 2 * 24) / 25 - 7.68) < 1e-9, 'about 7.7 in the heat');
  assert.equal(N.hunger.rise * 24, 60, 'about two tins a day');
  assert.equal(-itemDef(data, 'tinned_beans').hunger * 2, 60);
  // No water: dehydrated after 22.5 hours, dead 25 hours later.
  const dry = fresh();
  needHours(dry, 22, { hunger: 0, heat: 0 });
  assert.ok(dry.player.needStage.thirst < 4, 'not dehydrated at 22 h');
  needHours(dry, 1, { hunger: 0, heat: 0 });
  assert.equal(dry.player.needStage.thirst, 4, 'dehydrated by 23 h');
  needHours(dry, 23.5, { hunger: 0, heat: 0 });
  assert.equal(dry.player.dead, false, 'alive at 46.5 h');
  needHours(dry, 1.5, { hunger: 0, heat: 0 });
  assert.equal(dry.player.dead, true, 'dead by 48 h');
  assert.equal(dry.death.cause, 'thirst');
  // No food: starving after 36 hours, dead 100 hours later (about 5.7 days).
  const starve = fresh();
  needHours(starve, 135, { thirst: 0, heat: 0 });
  assert.equal(starve.player.dead, false, 'alive at 135 h');
  needHours(starve, 1.5, { thirst: 0, heat: 0 });
  assert.equal(starve.player.dead, true, 'dead by 136.5 h (5.7 days)');
  assert.equal(starve.death.cause, 'hunger');
});

test('food and drink values from the brief', () => {
  const v = (id) => { const d = itemDef(data, id); return [d.hunger, d.thirst]; };
  assert.deepEqual(v('tinned_beans'), [-30, -5]); assert.deepEqual(v('tinned_soup'), [-30, -15]);
  assert.deepEqual(v('tinned_fruit'), [-15, -15]); assert.deepEqual(v('bread'), [-25, 0]);
  assert.deepEqual(v('meat_pie'), [-30, 0]); assert.deepEqual(v('jerky'), [-15, 8]); assert.deepEqual(v('apple'), [-10, -8]);
  assert.deepEqual(v('water_bottle'), [0, -25]); assert.deepEqual(v('cordial'), [-5, -20]); assert.deepEqual(v('long_life_milk'), [-8, -20]);
  assert.deepEqual(v('beer'), [-3, -5]); assert.equal(itemDef(data, 'beer').stress, -15);
  assert.equal(itemDef(data, 'long_life_milk').uses, 4);
  const days = (id) => (itemDef(data, id).spoil === null ? null : itemDef(data, id).spoil / 24);
  assert.deepEqual(['bread', 'meat_pie', 'biscuits', 'jerky', 'apple', 'cheese', 'jam', 'frozen_snags', 'potatoes', 'eggs', 'rice', 'tinned_beans'].map(days), [4, 2, 90, 180, 10, 5, 180, 1, 30, 14, null, null]);
  // Eating and drinking move the needs.
  const sim = fresh();
  const p = sim.player;
  p.needs.hunger = 60; p.needs.thirst = 60;
  const apple = give(sim, 'apple');
  eat(sim, apple.uid);
  assert.equal(p.needs.hunger, 50); assert.equal(p.needs.thirst, 52);
  const w = give(sim, 'water_bottle');
  drink(sim, w.uid);
  assert.equal(p.needs.thirst, 27);
  p.needs.stress = 40;
  drink(sim, give(sim, 'beer').uid);
  assert.equal(p.needs.stress, 25, 'beer eases stress by 15');
});

test('fresh, stale after its time (half the food), rotten after twice (sick 60% of the time)', () => {
  const sim = fresh();
  const p = sim.player;
  const bread = give(sim, 'bread', { age: 95 });
  assert.equal(freshness(sim, bread), 'fresh');
  bread.age = 97;
  assert.equal(freshness(sim, bread), 'stale');
  p.needs.hunger = 60;
  eat(sim, bread.uid);
  assert.equal(p.needs.hunger, 47.5, 'stale bread: half of -25');
  let sick = 0;
  const n = 2000;
  for (let i = 0; i < n; i++) {
    p.illness.stomach = null;
    const pie = give(sim, 'meat_pie', { age: 24 * 4 + 1 });
    assert.equal(freshness(sim, pie), 'rotten');
    eat(sim, pie.uid);
    if (p.illness.stomach) sick++;
  }
  assert.ok(Math.abs(sick / n - 0.6) < 0.04, 'sick ' + (sick / n).toFixed(3) + ' of the time');
});

test('food sickness: hunger +20 and condition -15 over 6 hours, shown only as Sickness', () => {
  const sim = fresh();
  const p = sim.player;
  sim.player.illness.stomach = { left: 6, source: 'food' };
  const c0 = p.condition, h0 = p.needs.hunger;
  for (let i = 0; i < 6 * 60; i++) { stepIllness(sim, 1); }
  assert.ok(Math.abs(c0 - p.condition - 15) < 0.01);
  assert.ok(Math.abs(p.needs.hunger - h0 - 20) < 0.01);
  assert.equal(p.illness.stomach, null);
});

test('a fridge with power keeps food five times longer', () => {
  const sim = fresh('kitchen');
  const fridge = [...sim.containers.values()].find((c) => c.kind === 'fridge');
  const bench = [...sim.containers.values()].find((c) => c.furnType === 'counter');
  assert.equal(fridge.cold, true, 'the house has power');
  markSearched(sim, fridge); markSearched(sim, bench);
  const inFridge = makeItem(sim, 'cheese'), out = makeItem(sim, 'cheese');
  fridge.items.push(inFridge); bench.items.push(out);
  for (let h = 0; h < 6 * 24; h++) stepSpoil(sim, 60);
  assert.equal(freshness(sim, out), 'stale', 'cheese on the bench is stale after 6 days');
  assert.equal(freshness(sim, inFridge), 'fresh', 'in the fridge it lasts 25 days');
  assert.ok(Math.abs(inFridge.age - 6 * 24 / 5) < 0.5);
});

test('long-life milk keeps 30 days sealed and 2 days once opened', () => {
  const sim = fresh();
  const milk = give(sim, 'long_life_milk', { age: 20 * 24 });
  assert.equal(freshness(sim, milk), 'fresh');
  drink(sim, milk.uid);
  const opened = sim.player.inv.find((i) => i.id === 'long_life_milk');
  assert.equal(opened.openAge, 0);
  for (let h = 0; h < 49; h++) stepSpoil(sim, 60);
  assert.equal(freshness(sim, opened), 'stale', 'opened milk goes off after 2 days');
});

test('taps: drink -25, fill an empty bottle; the creek can make you sick, 30% a drink', () => {
  const sim = fresh('kitchen');
  const sink = [...sim.containers.values()].find((c) => c.furnType === 'counter_sink');
  teleportPlayer(sim, sink.x, sink.box[3] + 0.5);
  const tap = waterNearby(sim);
  assert.ok(tap && tap.kind === 'tap' && tap.name === 'Kitchen tap');
  const p = sim.player;
  p.needs.thirst = 60;
  assert.ok(useWater(sim, tap.id, 'drinkWater').ok);
  assert.equal(p.needs.thirst, 35);
  give(sim, 'empty_bottle');
  assert.ok(useWater(sim, tap.id, 'fillBottle').ok);
  const filled = p.inv.find((i) => i.id === 'water_bottle');
  assert.ok(filled && filled.uses === 3 && !filled.unsafe, 'a full, safe water bottle');
  assert.ok(!p.inv.some((i) => i.id === 'empty_bottle'));
  // Splash: -25 heat, once per 30 minutes.
  p.needs.heat = 60;
  assert.ok(useWater(sim, tap.id, 'splash').ok);
  assert.equal(p.needs.heat, 35);
  assert.equal(useWater(sim, tap.id, 'splash').ok, false, 'not again so soon');
  // The creek: 30% of drinks make you sick.
  const creek = [...sim.water.values()].find((s) => s.kind === 'creek');
  teleportPlayer(sim, creek.box[0] - 0.4, creek.box[1] + 0.5);
  let sick = 0;
  for (let i = 0; i < 2000; i++) { p.illness.stomach = null; useWater(sim, creek.id, 'drinkWater'); if (p.illness.stomach) sick++; }
  assert.ok(Math.abs(sick / 2000 - 0.3) < 0.035, 'creek ' + (sick / 2000).toFixed(3));
  // The tank and trough are there too; the trough is only for splashing.
  const kinds = new Set([...sim.water.values()].map((s) => s.kind));
  assert.deepEqual([...kinds].sort(), ['creek', 'tank', 'tap', 'trough']);
  assert.equal([...sim.water.values()].filter((s) => s.kind === 'tap').length, 3);
});

test('found food has some age on it, and the same seed gives the same', () => {
  const a = fresh('kitchen'), b = fresh('kitchen');
  for (const s of [a, b]) for (const c of s.containers.values()) markSearched(s, c);
  const ages = (s) => [...s.containers.values()].flatMap((c) => c.items.filter((i) => i.age !== undefined).map((i) => i.id + ':' + i.age.toFixed(4)));
  assert.deepEqual(ages(a), ages(b));
  assert.ok(ages(a).some((x) => !x.endsWith(':0.0000')), 'some found food is not brand new');
  stepSim(a, emptyInput(), DT);
});
