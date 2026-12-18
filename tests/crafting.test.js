// Milestone 6, Phase D: dismantling, materials, crafting, the new weapons and the tripwire.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { createSim, stepSim, emptyInput } from '../src/systems/sim.js';
import { addZombie } from '../src/systems/spawn.js';
import { makeItem } from '../src/entities/items.js';
import { queueAction, cancelActions } from '../src/systems/actions.js';
import { dismantleBlocked, dismantleSeconds, dismantleDef } from '../src/systems/dismantle.js';
import { craftBlocked, craftSeconds, recipeById } from '../src/systems/crafting.js';
import { countMaterial, takeMaterial } from '../src/systems/materials.js';
import { putOnFloor, getContainer } from '../src/systems/containers.js';
import { setSkillLevel, skillsOf } from '../src/systems/skills.js';
import { isFree } from '../src/world/collision.js';
import { snapshotSim, restoreSim } from '../src/save/snapshot.js';
import { giveWeapon } from '../src/systems/items.js';
import { hitZombie } from '../src/systems/combat.js';
import { applyCommands } from '../src/systems/commands.js';
import { rollLoot } from '../src/systems/loot.js';
import { craftEntries } from '../src/systems/makeview.js';

const data = await loadData();
const fresh = (seed = 'craft') => createSim(data, { seed, zombies: 0, scenario: 'yard' });
const steps = (sim, n) => { for (let i = 0; i < n; i++) stepSim(sim, emptyInput(), 1 / 30); };
const inv = (sim, id) => sim.player.inv.filter((i) => i.id === id).reduce((n, i) => n + i.qty, 0);
const onFloor = (sim, id) => [...sim.floor.values()].flatMap((c) => c.items).filter((i) => i.id === id).reduce((n, i) => n + i.qty, 0);
const add = (sim, id, qty = 1) => {
  const stack = data.files.items.items.find((i) => i.id === id).stack;
  let it = null;
  for (let left = qty; left > 0; left -= stack) { it = makeItem(sim, id, { qty: Math.min(stack, left) }); sim.player.inv.push(it); }
  return it;
};
/** Stand beside a piece of furniture. */
function beside(sim, f) { const p = sim.player; p.x = p.prevX = f.collide[0] - 0.7; p.y = p.prevY = (f.collide[1] + f.collide[3]) / 2; sim.god = true; }
const find = (sim, type) => sim.world.furniture.find((f) => f.type === type && !f.removed);
const empty = (sim, f) => { const c = sim.containers.get('f:' + f.id); if (c) { c.rolled = true; c.searched = true; c.items = []; } };

// ---- Dismantling ----
const TABLE = {
  chair: [4, { plank: 1, nails: 2 }],
  coffee_table: [5, { plank: 2, nails: 4 }],
  hall_table: [5, { plank: 2, nails: 4 }],
  bedside: [5, { plank: 2, nails: 4 }],
  dining_table: [8, { plank: 3, nails: 6 }],
  desk: [8, { plank: 3, nails: 6 }],
  bed_double: [10, { plank: 4, nails: 8, rag: 2 }],
  wardrobe: [12, { plank: 5, nails: 10 }],
  bookshelf: [12, { plank: 5, nails: 10 }],
  dresser: [12, { plank: 5, nails: 10 }],
  couch_3: [10, { plank: 2, rag: 4 }],
  armchair: [10, { plank: 2, rag: 4 }],
};

test('every piece in the brief takes its time and gives its materials onto the floor', () => {
  for (const [type, [secs, gives]] of Object.entries(TABLE)) {
    const sim = fresh();
    let f = find(sim, type);
    if (!f) f = (() => { const town = createSim(data, { seed: 'craft', zombies: 0, scenario: 'new_town' }); const g = town.world.furniture.find((q) => q.type === type); return g ? (sim.__town = town, g) : null; })();
    if (!f || sim.__town) { // not in the yard: use the town for this type
      const town = createSim(data, { seed: 'craft', zombies: 0, scenario: 'new_town' });
      const g = find(town, type); assert.ok(g, type + ' exists in the town');
      beside(town, g); empty(town, g); add(town, 'saw');
      assert.equal(dismantleSeconds(town, g), secs, type + ' time');
      queueAction(town, { kind: 'dismantle', fid: g.id });
      steps(town, Math.ceil(30 * (secs + 0.3)));
      assert.equal(g.removed, true, type + ' is gone');
      for (const [id, n] of Object.entries(gives)) assert.equal(onFloor(town, id), n, type + ' gives ' + n + ' ' + id);
      continue;
    }
    beside(sim, f); empty(sim, f); add(sim, 'saw');
    assert.equal(dismantleSeconds(sim, f), secs, type + ' time');
    queueAction(sim, { kind: 'dismantle', fid: f.id });
    steps(sim, Math.ceil(30 * (secs + 0.3)));
    assert.equal(f.removed, true);
    for (const [id, n] of Object.entries(gives)) assert.equal(onFloor(sim, id), n, type + ' gives ' + n + ' ' + id);
  }
});

test('metal shop shelving takes 10 s and a screwdriver or wrench, and gives a sheet of metal', () => {
  const town = createSim(data, { seed: 'craft', zombies: 0, scenario: 'new_town' });
  const f = find(town, 'shop_shelf');
  beside(town, f); empty(town, f);
  assert.equal(dismantleBlocked(town, f), 'dismNeedDriver');
  add(town, 'saw');
  assert.equal(dismantleBlocked(town, f), 'dismNeedDriver', 'a saw is not for metal');
  add(town, 'wrench');
  assert.equal(dismantleBlocked(town, f), null);
  assert.equal(dismantleSeconds(town, f), 10);
  queueAction(town, { kind: 'dismantle', fid: f.id });
  steps(town, 30 * 10.3);
  assert.equal(onFloor(town, 'sheet_metal'), 1);
});

test('a hammer will do for wood at twice the time; with neither you cannot; Carpentry makes it quicker', () => {
  const sim = fresh(); const f = find(sim, 'chair') || find(sim, 'dining_table');
  beside(sim, f); empty(sim, f);
  assert.equal(dismantleBlocked(sim, f), 'dismNeedSaw');
  add(sim, 'hammer');
  assert.equal(dismantleBlocked(sim, f), null);
  const base = dismantleDef(sim, f).seconds;
  assert.equal(dismantleSeconds(sim, f), base * 2);
  add(sim, 'saw');
  assert.equal(dismantleSeconds(sim, f), base);
  setSkillLevel(sim, 'carpentry', 2);
  assert.ok(Math.abs(dismantleSeconds(sim, f) - base * 0.9) < 1e-9);
});

test('it must be empty, makes 10 m of noise, earns 10 Carpentry, and sinks, stoves, toilets, baths and cars cannot be taken apart', () => {
  const town = createSim(data, { seed: 'craft', zombies: 0, scenario: 'new_town' });
  add(town, 'saw');
  const wardrobe = find(town, 'wardrobe');
  beside(town, wardrobe);
  assert.equal(dismantleBlocked(town, wardrobe), 'dismNotEmpty', 'not searched');
  const c = getContainer(town, 'f:' + wardrobe.id); c.rolled = true; c.searched = true; c.items = [makeItem(town, 'rag')];
  assert.equal(dismantleBlocked(town, wardrobe), 'dismNotEmpty', 'not empty');
  c.items = [];
  assert.equal(dismantleBlocked(town, wardrobe), null);
  const noises = []; town.bus.on('noise', (e) => noises.push(e));
  queueAction(town, { kind: 'dismantle', fid: wardrobe.id });
  steps(town, 30);
  assert.ok(noises.some((n) => n.kind === 'dismantle' && n.radius === 10), 'noise 10 m');
  steps(town, 30 * 12);
  assert.equal(skillsOf(town).xp.carpentry, 10);
  for (const type of ['counter_sink', 'stove', 'toilet', 'bath', 'car_red', 'car_ute', 'fridge', 'washing_machine', 'tractor']) assert.equal(dismantleDef(town, { type }), null, type + ' stays');
});

test('taking furniture away frees its place: you can walk through it, and it stays gone after a save and load', () => {
  const sim = fresh(); const f = find(sim, 'dining_table'); assert.ok(f);
  const cx = (f.collide[0] + f.collide[2]) / 2, cy = (f.collide[1] + f.collide[3]) / 2;
  assert.equal(isFree(sim.world, cx, cy, 0.3), false, 'solid before');
  beside(sim, f); add(sim, 'saw');
  queueAction(sim, { kind: 'dismantle', fid: f.id });
  steps(sim, 30 * 8.5);
  assert.equal(isFree(sim.world, cx, cy, 0.3), true, 'free after');
  const snap = JSON.parse(JSON.stringify(snapshotSim(sim)));
  const twin = fresh();
  restoreSim(twin, snap);
  assert.equal(isFree(twin.world, cx, cy, 0.3), true, 'free after loading');
  assert.equal(twin.world.furniture[f.id].removed, true);
  assert.deepEqual(twin.removed, sim.removed);
  assert.equal(onFloor(twin, 'plank'), onFloor(sim, 'plank'));
});

// ---- Materials ----
test('materials are counted from your pack and from the floor and searched containers within 2 m, and taken carried-first', () => {
  const sim = fresh(); const p = sim.player;
  add(sim, 'plank', 2);
  putOnFloor(sim, makeItem(sim, 'plank', { qty: 3 }), p.x + 1, p.y);
  putOnFloor(sim, makeItem(sim, 'plank', { qty: 5 }), p.x + 6, p.y);
  assert.equal(countMaterial(sim, 'plank'), 5, 'the ones 6 m away do not count');
  const c = [...sim.containers.values()].find((q) => Math.hypot(q.x - p.x, q.y - p.y) < 2.5);
  if (c) { c.rolled = true; c.searched = true; c.items = [makeItem(sim, 'plank')]; if (Math.hypot(c.x - p.x, c.y - p.y) <= 2) assert.equal(countMaterial(sim, 'plank'), 6); }
  assert.equal(takeMaterial(sim, 'plank', 4), true);
  assert.equal(inv(sim, 'plank'), 0, 'carried first');
  assert.equal(onFloor(sim, 'plank') >= 5, true);
  assert.equal(takeMaterial(sim, 'plank', 50), false, 'not enough: nothing taken');
  const tape = add(sim, 'duct_tape'); assert.equal(countMaterial(sim, 'duct_tape'), tape.uses, 'tape counts its uses');
  assert.equal(makeItem(sim, 'plank').qty, 1);
  assert.equal(data.files.items.items.find((i) => i.id === 'plank').weight, 1.5, 'planks stay 1.5 kg');
});

// ---- Recipes ----
const RECIPES = {
  wooden_spear: { inputs: { plank: 1 }, tool: 'kitchen_knife', carp: 0, secs: 8, makes: 'wooden_spear' },
  sharpened_picket: { inputs: { fence_picket: 1 }, tool: 'kitchen_knife', carp: 0, secs: 5, makes: 'sharpened_picket' },
  nailed_bat: { inputs: { cricket_bat: 1, nails: 6 }, tool: 'hammer', carp: 1, secs: 6, makes: 'nailed_bat' },
  splint: { inputs: { plank: 1, rag: 2 }, tool: 'saw', carp: 0, secs: 6, makes: 'splint' },
  can_tripwire: { inputs: { empty_can: 2, wire: 1 }, tool: null, carp: 0, secs: 6, makes: 'can_tripwire' },
  spear_knife: { inputs: { wooden_spear: 1, kitchen_knife: 1, duct_tape: 1 }, tool: null, carp: 1, secs: 5, makes: 'spear_knife' },
};

test('each recipe: its inputs, tool, Carpentry level and time; it makes its thing and uses exactly its inputs', () => {
  assert.equal(data.files.crafting.recipes.length, 6);
  for (const [id, R] of Object.entries(RECIPES)) {
    const sim = fresh();
    const r = recipeById(sim, id);
    assert.deepEqual(Object.fromEntries(r.inputs.map((i) => [i.item, i.qty])), R.inputs, id + ' inputs');
    assert.equal(r.seconds, R.secs, id + ' time'); assert.equal(r.carpentry, R.carp, id + ' level');
    assert.equal(craftBlocked(sim, id), R.carp ? 'craftSkill' : (R.tool ? 'craftTool' : 'craftMaterials'));
    setSkillLevel(sim, 'carpentry', R.carp);
    if (R.tool) { assert.equal(craftBlocked(sim, id), 'craftTool', id + ' needs its tool'); add(sim, R.tool); }
    assert.equal(craftBlocked(sim, id), 'craftMaterials', id + ' needs its materials');
    for (const [item, n] of Object.entries(R.inputs)) add(sim, item, n);
    assert.equal(craftBlocked(sim, id), null, id + ' ready');
    const before = Object.fromEntries(Object.keys(R.inputs).map((k) => [k, countMaterial(sim, k)]));
    // Cancelling loses nothing.
    queueAction(sim, { kind: 'craft', id });
    steps(sim, Math.floor(30 * (R.secs / 2)));
    cancelActions(sim, 'esc');
    steps(sim, 30);
    assert.equal(inv(sim, R.makes), 0, id + ': nothing made after cancelling');
    for (const k of Object.keys(R.inputs)) assert.equal(countMaterial(sim, k), before[k], id + ': ' + k + ' kept');
    queueAction(sim, { kind: 'craft', id });
    steps(sim, Math.ceil(30 * (R.secs * Math.max(0.2, 1 - 0.05 * R.carp)) + 5));
    assert.equal(inv(sim, R.makes) + onFloor(sim, R.makes), 1, id + ' made');
    for (const [k, n] of Object.entries(R.inputs)) assert.equal(countMaterial(sim, k) - (k === R.makes ? 1 : 0), before[k] - n, id + ': ' + k + ' used');
    assert.equal(skillsOf(sim).xp.carpentry >= 10 * Object.keys(R.inputs).length, true, id + ' earns 10 for each material');
  }
});

test('the Craft tab shows every recipe with what you have, and greys out the ones you cannot do, with the reason', () => {
  const sim = fresh();
  const list = craftEntries(sim);
  assert.equal(list.length, 6);
  assert.ok(list.every((e) => !e.ok && /needs/.test(e.state)));
  add(sim, 'plank'); add(sim, 'kitchen_knife');
  const spear = craftEntries(sim).find((e) => e.id === 'wooden_spear');
  assert.equal(spear.ok, true); assert.equal(spear.state, 'ready');
  assert.deepEqual(spear.materials, [{ name: 'Plank', have: 1, need: 1 }]);
  assert.equal(spear.tools[0].ok, true); assert.equal(spear.seconds, 8);
  assert.equal(craftEntries(sim).find((e) => e.id === 'nailed_bat').state, 'needs Carpentry 1');
});

test('the commands from the window and menus queue the work, and say why not', () => {
  const sim = fresh(); const lines = []; sim.bus.on('message', (e) => lines.push(e.text));
  applyCommands(sim, [{ do: 'craft', id: 'wooden_spear' }]);
  assert.ok(lines.some((l) => /tool|short|Carpentry/i.test(l)), lines.join('|'));
  add(sim, 'plank'); add(sim, 'kitchen_knife');
  applyCommands(sim, [{ do: 'craft', id: 'wooden_spear' }]);
  assert.equal(sim.player.queue.length, 1);
});

// ---- Weapons ----
const A = data.files.combat.attacks;
test('the new weapons have their own rows: spear long and weak (20 hits), picket sharper (12), nailed bat harder, spear with knife', () => {
  assert.ok(A.spear.reach > A.bat.reach && A.spear.damage[1] < A.bat.damage[0] + 10 && A.spear.breaksAfter === 20);
  assert.ok(A.sharp_picket.damage[0] > A.picket.damage[0] && A.sharp_picket.breaksAfter === 12);
  assert.ok(A.nailed_bat.damage[0] > A.bat.damage[0]);
  assert.ok(A.spear_knife.damage[1] > A.spear.damage[1] && A.spear_knife.reach === A.spear.reach);
  for (const [item, key] of [['wooden_spear', 'spear'], ['sharpened_picket', 'sharp_picket'], ['nailed_bat', 'nailed_bat'], ['spear_knife', 'spear_knife']]) {
    const d = data.files.items.items.find((i) => i.id === item);
    assert.equal(d.weapon, key); assert.ok(data.files.combat.weapons[key], item + ' has a look in the hand');
    const sim = fresh(); giveWeapon(sim, item);
    const inst = sim.player.weapon; assert.ok(inst, item + ' can be held');
    const broke = []; sim.bus.on('weaponBroke', (e) => broke.push(e));
    for (let i = 0; i < A[key].breaksAfter; i++) { const z = addZombie(sim, sim.player.x + 1, sim.player.y, 0); z.health = 1e6; hitZombie(sim, z, key, A[key]); }
    assert.equal(broke.length, 1, item + ' breaks after ' + A[key].breaksAfter);
  }
});

// ---- Tripwire ----
test('a can tripwire is set with 2 s of work, rattles 12 m when a zombie walks into it, and drops its cans and wire', () => {
  const sim = fresh(); const p = sim.player;
  const t = add(sim, 'can_tripwire');
  p.facing = 0;
  queueAction(sim, { kind: 'setTrap', uid: t.uid });
  steps(sim, 30 * 2.2);
  assert.equal(sim.traps.length, 1);
  assert.equal(inv(sim, 'can_tripwire'), 0);
  const noises = []; sim.bus.on('noise', (e) => noises.push(e));
  const tr = sim.traps[0];
  const z = addZombie(sim, tr.x + 4, tr.y, Math.PI); z.state = 'wander'; z.timer = 99; z.goal = { x: tr.x - 3, y: tr.y }; z.moving = true;
  // Walk it through the wire.
  z.x = tr.x + 0.2; z.y = tr.y;
  steps(sim, 3);
  assert.equal(sim.traps.length, 0, 'sprung');
  assert.ok(noises.some((n) => n.kind === 'tripwire' && n.radius === 12));
  assert.equal(onFloor(sim, 'empty_can'), 2); assert.equal(onFloor(sim, 'wire'), 1);
  // A trap set and not sprung survives a save and load.
  const t2 = add(sim, 'can_tripwire'); queueAction(sim, { kind: 'setTrap', uid: t2.uid }); steps(sim, 30 * 2.2);
  const snap = JSON.parse(JSON.stringify(snapshotSim(sim)));
  const twin = fresh(); restoreSim(twin, snap);
  assert.deepEqual(twin.traps, sim.traps);
});

// ---- Guarantees ----
test('the hardware store always holds 24 planks, 200 nails, 2 saws, 2 hammers, 4 sheets, 2 tarps and 2 duct tape; every farm shed 6 planks and 30 nails; the Pryor shed a hammer, 6 planks and 40 nails', () => {
  const town = createSim(data, { seed: 'g', zombies: 0, scenario: 'new_town' });
  const inB = (id) => [...town.containers.values()].filter((c) => c.buildingId === id);
  const total = (b, item) => inB(b).reduce((n, c) => n + rollLoot(town, c).filter((i) => i.id === item).reduce((m, i) => m + i.qty, 0), 0);
  for (let s = 0; s < 40; s++) {
    for (const level of ['scarce', 'normal', 'plentiful']) {
      town.seedText = 'mat' + s; town.opts.loot = level;
      const want = { plank: 24, nails: 200, saw: 2, hammer: 2, sheet_metal: 4, tarp: 2, duct_tape: 2 };
      for (const [item, n] of Object.entries(want)) assert.ok(total('hardware', item) >= n, `seed ${s} ${level}: hardware ${item} ${total('hardware', item)} < ${n}`);
      for (const b of ['kerrigan_shed', 'osei_shed', 'delaney_shed', 'vukovic_shed', 'nguyen_shed', 'amaro_shed', 'whitlock_shed']) {
        assert.ok(total(b, 'plank') >= 6 && total(b, 'nails') >= 30, `seed ${s} ${level}: ${b}`);
      }
      assert.ok(total('shed', 'hammer') >= 1 && total('shed', 'plank') >= 6 && total('shed', 'nails') >= 40, `seed ${s} ${level}: Pryor shed`);
    }
  }
});

test('taking furniture apart never moves a guarantee: the same things are in the same containers either way', () => {
  const mk = () => createSim(data, { seed: 'g-dismantle', zombies: 0, scenario: 'new_town' });
  const rolledIn = (sim, b) => Object.fromEntries([...sim.containers.values()].filter((c) => c.buildingId === b).map((c) => [c.id, rollLoot(sim, c).map((i) => i.id + 'x' + i.qty).sort().join(',')]));
  for (const level of ['normal', 'scarce']) {
    const a = mk(); a.opts.loot = level;
    const base = rolledIn(a, 'hardware');
    const b = mk(); b.opts.loot = level;
    // Search two crate stacks and a rack, take one of each apart, then see what the others roll.
    const crates = [...b.containers.values()].filter((c) => c.buildingId === 'hardware' && c.furnType === 'crate_stack');
    const racks = [...b.containers.values()].filter((c) => c.buildingId === 'hardware' && c.furnType === 'timber_rack');
    for (const c of [crates[0], racks[0]]) { c.rolled = true; c.searched = true; c.items = []; const f = b.world.furniture[c.ref.id]; b.sim = b; b.containers.delete(c.id); f.removed = true; }
    const after = rolledIn(b, 'hardware');
    for (const id of Object.keys(after)) assert.equal(after[id], base[id], level + ' ' + id + ' rolls the same');
  }
});
