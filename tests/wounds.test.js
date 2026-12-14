// Wounds, clothing and healing (Milestone 4, D): where hits land, what they do, what clothing
// stops, bleeding, healing and what wounds do to you.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { createSim } from '../src/systems/sim.js';
import { rollPart, rollWoundType, addWound, zombieHit, stepWounds, bleedRate, woundEffects, partDef } from '../src/systems/wounds.js';
import { rollBlock, garmentOver } from '../src/systems/protection.js';
import { stepRecovery } from '../src/systems/condition.js';
import { makeItem, itemDef } from '../src/entities/items.js';
import { addZombie } from '../src/systems/spawn.js';

const data = await loadData();
const B = data.files.body;
const fresh = (opts = {}) => createSim(data, { seed: 'wounds', zombies: 0, scenario: 'yard', ...opts });
/** Advance wounds alone by whole hours, in 1/30 s steps. */
function woundHours(sim, h) { for (let i = 0; i < Math.round(h * 60 * 30); i++) stepWounds(sim, 1 / 30); }
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a.toFixed(4)} vs ${b}`);

/** Dress the player in exactly these garments. */
function dress(sim, ids) {
  const p = sim.player;
  p.inv = p.inv.filter((i) => !i.slot || itemDef(sim.data, i.id).category !== 'clothing');
  for (const id of ids) { const it = makeItem(sim, id); it.slot = itemDef(sim.data, id).slot[0]; p.inv.push(it); }
}

test('where a hit lands and what it is, over 100,000 rolls, match the brief', () => {
  const sim = fresh();
  const N = 100000, parts = {}, types = {};
  for (let i = 0; i < N; i++) { const p = rollPart(sim); parts[p] = (parts[p] || 0) + 1; }
  for (let i = 0; i < N; i++) { const t = rollWoundType(sim); types[t] = (types[t] || 0) + 1; }
  const want = { head: 5, neck: 7, torso: 29, leftArm: 12, rightArm: 12, leftHand: 8, rightHand: 8, leftLeg: 8, rightLeg: 8, leftFoot: 1.5, rightFoot: 1.5 };
  assert.equal(Object.values(want).reduce((a, b) => a + b, 0), 100);
  for (const [k, pc] of Object.entries(want)) near(parts[k] / N, pc / 100, 0.005, k);
  near(types.scratch / N, 0.70, 0.006, 'scratch');
  near(types.laceration / N, 0.22, 0.006, 'laceration');
  near(types.bite / N, 0.08, 0.004, 'bite');
});

test('the wound table: condition at once, bleeding, when it stops, pain, healing', () => {
  const W = B.wounds;
  assert.deepEqual([W.scratch.condition, W.scratch.bleed, W.scratch.stopsAfter, W.scratch.pain, W.scratch.heals], [4, 2, 2, 8, 24]);
  assert.deepEqual([W.laceration.condition, W.laceration.bleed, W.laceration.stopsAfter, W.laceration.pain, W.laceration.heals, W.laceration.healsStitched], [8, 10, 8, 25, 72, 48]);
  assert.deepEqual([W.bite.condition, W.bite.bleed, W.bite.stopsAfter, W.bite.pain, W.bite.heals], [12, 14, 12, 30, 96]);
  assert.deepEqual([W.fracture.condition, W.fracture.bleed, W.fracture.pain, W.fracture.heals, W.fracture.healsSplinted], [10, 0, 45, 336, 240]);
  assert.deepEqual([W.burn.condition, W.burn.bleed, W.burn.pain, W.burn.heals], [6, 0, 30, 96]);
  const sim = fresh();
  addWound(sim, 'torso', 'bite', { cause: 'zombies' });
  assert.equal(sim.player.condition, 88);
  assert.equal(sim.player.needs.pain, 30);
});

test('each garment blocks its share of hits where it covers (bites at half) and wears 10 a block', () => {
  const table = { singlet: 0.05, work_shirt: 0.15, jumper: 0.25, leather_jacket: 0.6, jeans: 0.3, work_shorts: 0.1, boots: 0.8, thongs: 0, work_gloves: 0.5, wide_brim_hat: 0.1 };
  const covers = { singlet: ['torso'], work_shirt: ['torso', 'arms'], jumper: ['torso', 'arms'], leather_jacket: ['torso', 'arms'], jeans: ['legs'], work_shorts: ['upperLegs'], boots: ['feet'], thongs: ['feet'], work_gloves: ['hands'], wide_brim_hat: ['head'] };
  const warmth = { singlet: 0, work_shirt: 2, jumper: 6, leather_jacket: 8, jeans: 2, work_shorts: 0, boots: 1, thongs: 0, work_gloves: 1, wide_brim_hat: -3 };
  const partFor = { torso: 'torso', arms: 'leftArm', legs: 'leftLeg', upperLegs: 'rightLeg', feet: 'leftFoot', hands: 'rightHand', head: 'head' };
  for (const [id, block] of Object.entries(table)) {
    const d = itemDef(data, id);
    assert.equal(d.block, block, id + ' block');
    assert.deepEqual(d.covers, covers[id], id + ' covers');
    assert.equal(d.warmth, warmth[id], id + ' warmth');
    const sim = fresh();
    dress(sim, [id]);
    const part = partDef(sim, partFor[covers[id][0]]);
    const upper = covers[id][0] === 'upperLegs';
    const g = garmentOver(sim, part, upper);
    assert.ok(g && g.id === id, id + ' covers ' + part.id);
    for (const [type, k] of [['laceration', 1], ['bite', 0.5]]) {
      let n = 0;
      const N = 20000;
      for (let i = 0; i < N; i++) { g.cond = 100; if (rollBlock(sim, part, type, upper)) n++; }
      near(n / N, block * k, 0.012, `${id} ${type}`);
    }
    g.cond = 100;
    if (block > 0) {
      let tries = 0;
      while (!rollBlock(sim, part, 'scratch', upper) && tries < 1000) { tries++; g.cond = 100; }
      assert.equal(g.cond, 90, id + ' loses 10 condition when it blocks');
    }
  }
  // Worn through: no more protection. Work shorts cover only above the knee.
  const sim = fresh();
  dress(sim, ['boots', 'work_shorts']);
  const boots = sim.player.inv.find((i) => i.id === 'boots');
  boots.cond = 0;
  for (let i = 0; i < 200; i++) assert.equal(rollBlock(sim, partDef(sim, 'leftFoot'), 'scratch', false), null);
  assert.equal(garmentOver(sim, partDef(sim, 'leftLeg'), false), null, 'shorts leave the lower leg bare');
});

test('a zombie hit wounds through the clothing roll; a block wounds nothing but still counts as a hit', () => {
  const sim = fresh();
  const z = addZombie(sim, sim.player.x + 0.7, sim.player.y, Math.PI);
  let hits = 0, blocked = 0, wounds = 0;
  sim.bus.on('playerHit', (e) => { hits++; if (e.blocked) blocked++; });
  sim.bus.on('wounded', () => wounds++);
  for (let i = 0; i < 400; i++) {
    sim.player.condition = sim.player.blood = 100; sim.player.wounds.length = 0; sim.player.illness.zombie = null;
    for (const it of sim.player.inv) it.cond = 100;
    zombieHit(sim, z);
  }
  assert.equal(hits, 400);
  assert.equal(blocked + wounds, 400);
  // Start clothes: work shirt (torso and arms), jeans, boots: about one hit in seven is stopped.
  assert.ok(blocked > 34 && blocked < 86, 'blocked ' + blocked);
});

test('bleeding: per hour until it stops by itself; the neck bleeds double; then blood comes back', () => {
  const sim = fresh(), p = sim.player;
  const w = addWound(sim, 'leftArm', 'laceration');
  woundHours(sim, 1);
  near(100 - p.blood, 10, 0.01, 'one hour of a laceration');
  woundHours(sim, 7.5);
  near(100 - p.blood, 80, 0.05, 'stops after 8 hours');
  assert.equal(bleedRate(sim, w), 0);
  const s2 = fresh();
  addWound(s2, 'neck', 'scratch');
  woundHours(s2, 3);
  near(100 - s2.player.blood, 8, 0.02, 'a neck scratch: 2 x 2 an hour for 2 hours');
  // Not bleeding: blood comes back 2 an hour.
  s2.player.needs.hunger = s2.player.needs.thirst = 0;
  for (let i = 0; i < 1800; i++) stepRecovery(s2, 1 / 30, false, false);
  near(s2.player.blood, 94, 0.02, 'blood back 2 an hour');
});

test('condition heals 1 an hour awake, 3 asleep, only fed, watered, not bleeding and not sick', () => {
  const sim = fresh(), p = sim.player;
  const run = (bleeding, ill) => { for (let i = 0; i < 1800; i++) stepRecovery(sim, 1 / 30, bleeding, ill); };
  p.condition = 50; p.needs.hunger = 10; p.needs.thirst = 10;
  run(false, false); near(p.condition, 51, 0.01, 'awake');
  p.sleep = { where: 'bed' }; run(false, false); near(p.condition, 54, 0.01, 'asleep');
  p.sleep = null;
  run(true, false); near(p.condition, 54, 0.001, 'not while bleeding');
  run(false, true); near(p.condition, 54, 0.001, 'not while sick');
  p.needs.thirst = 50; run(false, false); near(p.condition, 54, 0.001, 'not while thirsty');
});

test('wounds heal in their time; pain is the sum of wounds, at most 100', () => {
  const sim = fresh(), p = sim.player;
  addWound(sim, 'torso', 'scratch');
  addWound(sim, 'leftLeg', 'fracture');
  addWound(sim, 'rightArm', 'bite');
  assert.equal(p.needs.pain, 8 + 45 + 30);
  addWound(sim, 'head', 'laceration');
  assert.equal(p.needs.pain, 100, 'at most 100');
  p.blood = 1e9; // keep alive through the bleeding for this test
  woundHours(sim, 24.01);
  assert.ok(!p.wounds.some((w) => w.type === 'scratch'), 'scratch healed in 24 h');
  assert.ok(p.wounds.some((w) => w.type === 'laceration'), 'laceration still there');
});

test('hurt arms weaken blows and slow work; hurt legs slow you; a broken leg halves speed, no running', () => {
  const sim = fresh(), p = sim.player;
  assert.deepEqual(woundEffects(sim), { speed: 1, run: true, damage: 1, actions: 1 });
  addWound(sim, 'leftHand', 'scratch');
  let e = woundEffects(sim);
  near(e.damage, 0.8, 1e-9, 'arm damage'); near(e.actions, 1.2, 1e-9, 'arm actions'); assert.equal(e.speed, 1);
  p.wounds.length = 0;
  addWound(sim, 'rightFoot', 'scratch');
  e = woundEffects(sim);
  near(e.speed, 0.85, 1e-9, 'leg speed'); assert.equal(e.run, true);
  const f = addWound(sim, 'leftLeg', 'fracture');
  e = woundEffects(sim);
  near(e.speed, 0.5, 1e-9, 'broken leg'); assert.equal(e.run, false);
  f.splinted = true;
  e = woundEffects(sim);
  near(e.speed, 0.75, 1e-9, 'splinted: penalty halved'); assert.equal(e.run, false);
});

test('being dragged down breaks an arm or a leg about one time in ten', () => {
  const sim = fresh(), p = sim.player;
  let n = 0;
  const N = 20000;
  for (let i = 0; i < N; i++) {
    p.wounds.length = 0; p.condition = 100;
    sim.bus.emit('pulledDown', { x: p.x, y: p.y, count: 3 });
    if (p.wounds.length) { n++; assert.equal(p.wounds[0].type, 'fracture'); assert.ok(['leftArm', 'rightArm', 'leftLeg', 'rightLeg'].includes(p.wounds[0].part)); }
  }
  near(n / N, 0.1, 0.007, 'fracture chance');
});

test('bleeding to death says blood loss on the death record', () => {
  const sim = fresh(), p = sim.player;
  addWound(sim, 'neck', 'bite');
  addWound(sim, 'torso', 'bite');
  woundHours(sim, 4);
  assert.equal(p.dead, true);
  assert.equal(sim.death.cause, 'blood');
});

test('the same seed gives the same wounds', () => {
  const run = () => {
    const sim = fresh();
    const z = addZombie(sim, sim.player.x + 0.7, sim.player.y, Math.PI);
    for (let i = 0; i < 30; i++) { sim.player.condition = 100; zombieHit(sim, z); }
    return JSON.stringify(sim.player.wounds.map((w) => [w.part, w.type])) + JSON.stringify(sim.player.illness);
  };
  assert.equal(run(), run());
});
