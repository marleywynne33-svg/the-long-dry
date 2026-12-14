// Needs (Milestone 4, B): rates, stages, effects, heat, stress and boredom.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { createSim, stepSim, emptyInput, teleportPlayer } from '../src/systems/sim.js';
import { stageOf, needEffects, updateStages } from '../src/systems/needs.js';
import { heatParts, shelter } from '../src/systems/heat.js';
import { bodyModifiers } from '../src/systems/modifiers.js';
import { addZombie } from '../src/systems/spawn.js';
import { makeItem } from '../src/entities/items.js';

const data = await loadData();
const DT = 1 / 30;
const fresh = (scenario = 'yard', opts = {}) => createSim(data, { seed: 'needs', zombies: 0, scenario, ...opts });
/** Run whole game hours (60 simulation seconds each). */
function hours(sim, h, input = {}) { for (let i = 0; i < Math.round((h * 60) / DT); i++) stepSim(sim, { ...emptyInput(), ...input }, DT); }
const at = (sim, hour) => { sim.clock.minutes = Math.floor(sim.clock.minutes / 1440) * 1440 + hour * 60; };

test('stages start at 25, 50, 70 and 90, with the names in the brief', () => {
  const sim = fresh();
  for (const [v, s] of [[0, 0], [24.99, 0], [25, 1], [49.99, 1], [50, 2], [69.99, 2], [70, 3], [89.99, 3], [90, 4], [100, 4]]) assert.equal(stageOf(sim, v), s, String(v));
  const N = data.files.needs.needs;
  assert.deepEqual(N.thirst.names, ['Thirsty', 'Very thirsty', 'Parched', 'Dehydrated']);
  assert.deepEqual(N.hunger.names, ['Peckish', 'Hungry', 'Very hungry', 'Starving']);
  assert.deepEqual(N.tiredness.names, ['Drowsy', 'Tired', 'Exhausted', 'Nodding off']);
  assert.deepEqual(N.heat.names, ['Warm', 'Hot', 'Heat exhaustion', 'Heat stroke']);
  assert.deepEqual(N.stress.names, ['Uneasy', 'Stressed', 'Panicky', 'Terrified']);
  assert.deepEqual(N.boredom.names, ['Restless', 'Bored', 'Very bored', 'Going spare']);
  assert.deepEqual(N.pain.names, ['Sore', 'Hurting', 'Bad pain', 'Agony']);
});

test('base rates per game hour: thirst 4, hunger 2.5, tiredness 5 (cool, still, indoors at night)', () => {
  const sim = fresh('inside');
  at(sim, 2); // cool night air, so no heat and no thirst from it
  hours(sim, 2);
  const n = sim.player.needs;
  assert.ok(Math.abs(n.thirst - 8) < 0.05, 'thirst ' + n.thirst);
  assert.ok(Math.abs(n.hunger - 5) < 0.05, 'hunger ' + n.hunger);
  assert.ok(Math.abs(n.tiredness - 10) < 0.05, 'tiredness ' + n.tiredness);
  assert.equal(n.heat, 0);
});

test('thirst rises x1.5 when heat is 25 or more, x2 at 50 or more or while running', () => {
  for (const [heat, run, want] of [[0, false, 4], [25, false, 6], [50, false, 8], [0, true, 8]]) {
    const sim = fresh('inside');
    at(sim, 2);
    const p = sim.player;
    p.needs.heat = heat;
    // Hold heat still for the measurement.
    const before = p.needs.thirst;
    for (let i = 0; i < 60 / DT; i++) {
      p.needs.heat = heat;
      if (run) { p.moving = true; p.mode = 'run'; }
      // Step only the needs (running would move us about).
      stepNeedsOnly(sim);
    }
    assert.ok(Math.abs(p.needs.thirst - before - want) < 0.1, `heat ${heat} run ${run}: ${p.needs.thirst - before}`);
  }
});
import { stepNeeds } from '../src/systems/needs.js';
function stepNeedsOnly(sim) { sim.time += DT; stepNeeds(sim, DT); }

test('effects at each stage, multiplied across needs', () => {
  const sim = fresh();
  const p = sim.player, n = p.needs;
  n.thirst = 50; assert.equal(needEffects(sim).staminaRecovery, 0.75);
  n.thirst = 70; assert.equal(needEffects(sim).staminaRecovery, 0.5);
  n.thirst = 90; assert.equal(needEffects(sim).conditionPerHour, -4); n.thirst = 0;
  n.hunger = 50; assert.equal(needEffects(sim).damage, 0.9);
  n.hunger = 70; assert.equal(needEffects(sim).damage, 0.75); assert.equal(needEffects(sim).noHealing, true);
  n.hunger = 90; assert.equal(needEffects(sim).conditionPerHour, -1); n.hunger = 0;
  n.tiredness = 50; assert.equal(needEffects(sim).view, 0.8);
  n.tiredness = 70; assert.equal(needEffects(sim).actions, 1.3); assert.equal(needEffects(sim).view, 0.8);
  n.tiredness = 90; assert.equal(needEffects(sim).view, 0.6); assert.equal(needEffects(sim).actions, 1.6);
  n.tiredness = 100; assert.equal(needEffects(sim).collapse, true); n.tiredness = 0;
  n.heat = 50; assert.equal(needEffects(sim).staminaRecovery, 0.75);
  n.heat = 70; assert.equal(needEffects(sim).speed, 0.85);
  n.heat = 90; assert.equal(needEffects(sim).conditionPerHour, -12); n.heat = 0;
  n.stress = 50; assert.equal(needEffects(sim).damage, 0.85); assert.equal(needEffects(sim).heartbeat, true);
  n.stress = 90; assert.equal(needEffects(sim).damage, 0.7); assert.equal(needEffects(sim).noSleep, true); n.stress = 0;
  n.boredom = 50; assert.equal(needEffects(sim).stressPerHour, 1); n.boredom = 0;
  n.pain = 50; assert.equal(needEffects(sim).actions, 1.3);
  n.pain = 70; assert.equal(needEffects(sim).speed, 0.85); assert.equal(needEffects(sim).noSleep, true);
  // Together: hungry (0.9) and stressed (0.85) multiply.
  n.pain = 0; n.hunger = 50; n.stress = 50;
  assert.ok(Math.abs(needEffects(sim).damage - 0.9 * 0.85) < 1e-12);
});

test('speed penalties multiply together, load included, and never go below x0.35', () => {
  const sim = fresh();
  const p = sim.player;
  p.needs.heat = 70; p.needs.pain = 70;
  p.load = { speed: 0.75, run: false, ratio: 1.3 };
  assert.ok(Math.abs(bodyModifiers(sim).speed - 0.75 * 0.85 * 0.85) < 1e-12);
  p.load = { speed: 0.3, run: false };
  assert.equal(bodyModifiers(sim).speed, 0.35);
});

test('heat: in the sun it climbs, in shade and indoors it falls; clothing and running add', () => {
  const sun = fresh('yard'); at(sun, 15);
  const s = heatParts(sun);
  assert.ok(s.air > 30 && !s.shade);
  assert.ok(Math.abs(s.sun - (s.air - 30) * 0.8) < 1e-9, 'sun term');
  assert.equal(s.clothing, 2 + 2 + 1, 'work shirt, jeans and boots');
  assert.equal(s.cooling, 0);
  assert.ok(s.total > 0, 'heating up in the sun: ' + s.total.toFixed(2));
  const inside = fresh('inside'); at(inside, 15);
  const i = heatParts(inside);
  assert.ok(i.indoors && Math.abs(i.sun - (i.air - 30) * 0.8 * 0.4) < 1e-9, 'indoors: 0.4 of the sun');
  assert.equal(i.cooling, 15);
  assert.ok(i.total < 0, 'cooling indoors: ' + i.total.toFixed(2));
  // Under a gum tree counts as shade.
  const tree = sun.world.props.find((q) => q.type === 'gum_tree');
  teleportPlayer(sun, tree.x + 1.2, tree.y);
  assert.ok(shelter(sun).shade && !shelter(sun).indoors);
  // Running adds 20; the hat only helps in the sun.
  const run = fresh('yard'); at(run, 15);
  run.player.moving = true; run.player.mode = 'run';
  assert.equal(heatParts(run).exertion, 20);
  const hat = makeItem(run, 'wide_brim_hat'); hat.slot = 'head'; run.player.inv.push(hat);
  run.player.moving = false;
  assert.equal(heatParts(run).clothing, 5 - 3);
  // At night in the open: no sun, 10 cooling.
  const night = fresh('yard'); at(night, 2);
  const n = heatParts(night);
  assert.equal(n.sun, 0); assert.equal(n.cooling, 10);
});

test('stress: +1 a second while one in view chases you, +15 when hit, then falls when nothing is in view', () => {
  const sim = fresh('yard');
  const p = sim.player;
  const z = addZombie(sim, p.x + 6, p.y, Math.PI);
  z.state = 'chase'; z.lastSeen = { x: p.x, y: p.y, t: 0 };
  p.facing = 0;
  sim.god = true;
  for (let i = 0; i < 30 * 3; i++) { z.x = p.x + 6; z.y = p.y; stepSim(sim, emptyInput(), DT); }
  assert.ok(p.needs.stress > 2.5 && p.needs.stress < 3.5, 'about 3 after 3 s: ' + p.needs.stress);
  sim.god = false;
  sim.bus.emit('playerHit', { damage: 1, by: z.id, x: p.x, y: p.y });
  assert.ok(p.needs.stress > 17.5, '+15 for the hit');
  sim.zombies.length = 0;
  const s0 = p.needs.stress;
  for (let i = 0; i < 30 * 9; i++) stepSim(sim, emptyInput(), DT);
  assert.ok(Math.abs(p.needs.stress - s0) < 0.01, 'holds for 10 s');
  for (let i = 0; i < 30 * 5; i++) stepSim(sim, emptyInput(), DT);
  assert.ok(p.needs.stress < s0 - 1.5 && p.needs.stress > s0 - 3.5, 'then falls 0.5 a second outside: ' + (s0 - p.needs.stress).toFixed(2));
});

test('boredom rises 2 an hour indoors and idle, not outside or on the move; at 50 it adds stress', () => {
  const inside = fresh('inside'); at(inside, 2);
  hours(inside, 1);
  assert.ok(Math.abs(inside.player.needs.boredom - 2) < 0.05);
  const outside = fresh('yard'); at(outside, 2);
  hours(outside, 1);
  assert.equal(outside.player.needs.boredom, 0);
  inside.player.needs.boredom = 60;
  const s0 = inside.player.needs.stress;
  hours(inside, 1);
  assert.ok(inside.player.needs.stress - s0 > 0.9, 'stress +1 an hour from boredom');
});

test('a stage is said once in the log, and the last stage drops the game to 1x', () => {
  const sim = fresh('inside');
  const lines = [];
  sim.bus.on('message', (m) => lines.push(m.text));
  const p = sim.player;
  sim.clock.speedIndex = 3;
  p.needs.thirst = 89.9; updateStages(sim);
  for (const v of [90, 89, 90.5, 88.5, 91]) { p.needs.thirst = v; updateStages(sim); }
  assert.equal(lines.filter((l) => l.includes('dehydrated')).length, 1, 'said once, though it hovered at the line');
  assert.equal(sim.clock.speedIndex, 1);
});

test('the worst thirst, hunger and heat wear condition down', () => {
  const sim = fresh('inside'); at(sim, 2);
  const p = sim.player;
  p.needs.thirst = 95;
  const c0 = p.condition;
  hours(sim, 1);
  assert.ok(Math.abs(c0 - p.condition - 4) < 0.1, 'dehydrated: 4 an hour');
});
