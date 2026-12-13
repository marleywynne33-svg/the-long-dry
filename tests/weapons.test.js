// The seven new weapons (Milestone 3, F), and what a heavy load does to moving, running and swinging.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { createSim, stepSim, emptyInput } from '../src/systems/sim.js';
import { addZombie } from '../src/systems/spawn.js';
import { hitZombie } from '../src/systems/combat.js';
import { giveWeapon } from '../src/systems/items.js';
import { makeItem } from '../src/entities/items.js';
import { loadInfo } from '../src/systems/inventory.js';

const data = await loadData();
const C = data.files.combat, A = C.attacks;
const fresh = (opts = {}) => createSim(data, { seed: 'weapons', zombies: 0, scenario: 'yard', ...opts });
function steps(sim, n, input = emptyInput()) { for (let i = 0; i < n; i++) stepSim(sim, input, 1 / 30); }
const NEW = ['hammer', 'crowbar', 'axe', 'shovel', 'pipe', 'knife', 'machete'];
const ITEM = { hammer: 'hammer', crowbar: 'crowbar', axe: 'axe', shovel: 'shovel', pipe: 'steel_pipe', knife: 'kitchen_knife', machete: 'machete' };

test('each new weapon swings with its own wind-up, damage, reach and number of targets', () => {
  for (const w of NEW) {
    const a = A[w];
    const sim = fresh();
    const p = sim.player;
    giveWeapon(sim, ITEM[w]);
    assert.equal(p.weapon.type, w);
    // A row of zombies in front, just inside reach: no more than `targets` are hit by one swing.
    const zs = [];
    for (let i = 0; i < 4; i++) {
      const ang = ((i - 1.5) * Math.min(a.arc, 60) * Math.PI) / 180 / 4;
      const z = addZombie(sim, p.x + Math.cos(ang) * (a.reach * 0.8), p.y + Math.sin(ang) * (a.reach * 0.8), Math.PI);
      z.state = 'idle'; z.timer = 99; z.health = z.maxHealth = 1000; zs.push(z);
    }
    const hits = [];
    sim.bus.on('hit', (e) => hits.push(e));
    const inp = emptyInput(); inp.attackPressed = true; inp.aim = { x: p.x + 1, y: p.y };
    stepSim(sim, inp, 1 / 30);
    assert.equal(p.action.kind, w, w + ' swings as itself');
    steps(sim, Math.floor(a.windup * 30 + 1e-6) - 2);
    assert.equal(hits.length, 0, w + ': nothing lands during the wind-up');
    steps(sim, Math.ceil(C.activeSeconds * 30) + 3);
    assert.ok(hits.length >= 1 && hits.length <= a.targets, `${w} hit ${hits.length} of at most ${a.targets}`);
    for (const h of hits) {
      const lo = a.damage[0], hi = a.damage[1];
      assert.ok((h.damage >= lo && h.damage <= hi) || (h.head && h.damage >= lo * 2 && h.damage <= hi * 2), `${w} damage ${h.damage}`);
    }
    steps(sim, Math.ceil(a.recover * 30) + 2);
    assert.equal(p.action, null, w + ' recovers in time');
  }
});

test('reach: a zombie just beyond a weapon\'s reach is not hit', () => {
  for (const w of NEW) {
    const a = A[w], sim = fresh(), p = sim.player;
    giveWeapon(sim, ITEM[w]);
    // Facing away, so it does not see the player and step into reach.
    const z = addZombie(sim, p.x + a.reach + z0(sim) + 0.35, p.y, 0);
    z.state = 'idle'; z.timer = 99; z.health = 1000;
    const hits = [];
    sim.bus.on('hit', (e) => hits.push(e));
    const inp = emptyInput(); inp.attackPressed = true; inp.aim = { x: z.x, y: z.y };
    stepSim(sim, inp, 1 / 30);
    steps(sim, Math.ceil((a.windup + C.activeSeconds) * 30) + 2);
    assert.equal(hits.length, 0, w + ' does not reach');
  }
});
function z0(sim) { return sim.data.files.zombies.radius; }

test('knockdown chance and knockback follow the table (the knife never knocks down)', () => {
  for (const w of NEW) {
    const a = A[w], sim = fresh();
    let downs = 0;
    const n = 600;
    for (let i = 0; i < n; i++) {
      const z = addZombie(sim, sim.player.x + 1, sim.player.y, Math.PI);
      z.health = 1e6; z.state = 'idle';
      hitZombie(sim, z, w, a);
      if (z.state === 'down') downs++;
      sim.zombies.pop();
    }
    const rate = downs / n;
    assert.ok(Math.abs(rate - a.knockdown) < 0.06, `${w} knocks down ${rate.toFixed(2)}, table says ${a.knockdown}`);
    if (w === 'knife') assert.equal(downs, 0);
  }
});

test('each new weapon breaks after its number of hits, and wears as it goes', () => {
  for (const w of NEW) {
    const n = A[w].breaksAfter, sim = fresh();
    giveWeapon(sim, ITEM[w]);
    const inst = sim.player.weapon;
    const broke = [];
    sim.bus.on('weaponBroke', (e) => broke.push(e));
    for (let i = 0; i < n; i++) {
      assert.ok(sim.player.weapon, `${w} whole before hit ${i + 1}`);
      if (i === Math.floor(n / 2)) assert.ok(Math.abs(inst.cond - (100 - (100 * i) / n)) < 1e-6, w + ' wears evenly');
      const z = addZombie(sim, sim.player.x + 1, sim.player.y, 0); z.health = 1e6;
      hitZombie(sim, z, w, A[w]);
    }
    assert.equal(sim.player.weapon, null, w + ' broke');
    assert.equal(broke.length, 1);
    assert.ok(!sim.player.inv.includes(inst), 'and is gone from your hands');
  }
});

test('a heavy load slows you, makes running and swinging cost more, and stops running past 125%', () => {
  const speeds = [];
  for (const kg of [0, 13, 16.5]) {
    const sim = fresh();
    const p = sim.player;
    if (kg) { let n = Math.round(kg / 0.01); while (n > 0) { p.inv.push(makeItem(sim, 'nails', { qty: Math.min(100, n) })); n -= 100; } }
    const inp = emptyInput(); inp.moveY = 1; inp.run = true;
    const y0 = p.y, s0 = p.stamina;
    steps(sim, 30, inp);
    speeds.push({ kg, moved: p.y - y0, stamina: s0 - p.stamina, mode: p.mode, stage: loadInfo(sim).index });
  }
  const [light, heavy, very] = speeds;
  assert.equal(light.mode, 'run'); assert.equal(heavy.mode, 'run'); assert.equal(very.mode, 'walk', 'no running past 125%');
  assert.ok(Math.abs(heavy.moved / light.moved - 0.9) < 0.04, 'heavy: speed x0.9 (' + (heavy.moved / light.moved).toFixed(3) + ')');
  assert.ok(Math.abs(heavy.stamina / light.stamina - 1.25) < 0.06, 'heavy: running costs x1.25 (' + (heavy.stamina / light.stamina).toFixed(3) + ')');
  // Swinging the bat costs 9 stamina, 13.5 when very heavy.
  const sim = fresh(); const p = sim.player;
  let n = 1650; while (n > 0) { p.inv.push(makeItem(sim, 'nails', { qty: Math.min(100, n) })); n -= 100; }
  giveWeapon(sim, 'bat');
  const before = p.stamina, inp = emptyInput(); inp.attackPressed = true; inp.aim = { x: p.x + 1, y: p.y };
  stepSim(sim, inp, 1 / 30);
  assert.ok(Math.abs(before - p.stamina - A.bat.stamina * 1.5) < 0.5, 'a swing costs x1.5 (' + (before - p.stamina).toFixed(2) + ')');
});
