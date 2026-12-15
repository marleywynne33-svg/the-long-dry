// Saving (Milestone 5, B): a loaded game behaves exactly as if you had never left.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { createSim, stepSim, emptyInput } from '../src/systems/sim.js';
import { snapshotSim, restoreSim, SAVED_KEYS, REBUILT_KEYS, LAZY_KEYS } from '../src/save/snapshot.js';
import { encode, decode, checksum } from '../src/save/encode.js';
import { addWound } from '../src/systems/wounds.js';
import { getContainer } from '../src/systems/containers.js';
import { makeItem } from '../src/entities/items.js';
import { cancelActions } from '../src/systems/actions.js';

const data = await loadData();
const DT = 1 / 30;
const wire = (st) => JSON.parse(JSON.stringify(st));

/** The first place two plain values differ, as text (for a readable failure). */
function firstDiff(a, b, path = 'state') {
  if (Object.is(a, b)) return null;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return `${path}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`;
  if (Array.isArray(a) !== Array.isArray(b)) return `${path}: array vs object`;
  if (Array.isArray(a) && a.length !== b.length) return `${path}: length ${a.length} vs ${b.length}`;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const d = firstDiff(a[k], b[k], path + '.' + k); if (d) return d; }
  return null;
}


/**
 * Everything in the simulation that is not rebuilt from data, dumped generically (no knowledge of what a
 * save captures): so a field the save forgot shows up as a difference after a few hundred steps.
 */
function dump(sim) {
  const path = new Set(); // objects being walked now: meeting one again is a real cycle (a shared object is fine)
  const walk = (v, depth) => {
    if (v === null || typeof v !== 'object') return typeof v === 'function' ? '[fn]' : typeof v === 'number' && !Number.isFinite(v) ? String(v) : v;
    if (path.has(v)) return '[cycle]';
    if (v instanceof Map || Array.isArray(v) || !ArrayBuffer.isView(v)) path.add(v);
    let r;
    if (v instanceof Map) { r = {}; for (const [k, x] of v) r[k] = walk(x, depth + 1); }
    else if (ArrayBuffer.isView(v)) r = '[typed]';
    else if (Array.isArray(v)) r = v.map((x) => walk(x, depth + 1));
    else { r = {}; for (const k of Object.keys(v)) { if (k === 'ref' || k === 'def') continue; r[k] = walk(v[k], depth + 1); } }
    path.delete(v);
    return r;
  };
  const out = {};
  for (const k of Object.keys(sim)) {
    if (REBUILT_KEYS.includes(k)) continue;
    if (k === 'floor') { out.floor = {}; for (const [id, c] of sim.floor) if (c.items.length) out.floor[id] = walk(c.items, 1); continue; }
    if (k === 'containers') { out.containers = {}; for (const [id, c] of sim.containers) if (c.kind === 'body' || c.rolled || c.searched) out.containers[id] = walk({ r: c.rolled, s: c.searched, items: c.items }, 1); continue; }
    out[k] = walk(sim[k], 1);
  }
  out.doors = sim.world.doors.map((d) => walk({ open: d.open, swing: d.swing, anim: d.anim, hp: d.hp, broken: d.broken, shake: d.shake, locked: d.locked, leaf: d.leafRect }, 1));
  out.windows = sim.world.windows.map((x) => walk({ hp: x.hp, broken: x.broken, shake: x.shake }, 1));
  return out;
}

/** A deterministic sequence of presses, so two simulations can be fed the same thing. */
function input(i, sim) {
  const inp = emptyInput();
  inp.moveX = Math.sin(i / 37) > 0.3 ? 1 : Math.sin(i / 37) < -0.5 ? -1 : 0;
  inp.moveY = Math.cos(i / 53) > 0.4 ? 1 : Math.cos(i / 53) < -0.6 ? -1 : 0;
  inp.run = i % 120 < 50;
  inp.attackPressed = i % 19 === 0;
  inp.shovePressed = i % 71 === 0;
  inp.shoutPressed = i % 400 === 7;
  inp.interactPressed = i % 90 === 3;
  inp.aim = { x: sim.player.x + 1, y: sim.player.y + 0.4 };
  return inp;
}
const run = (sim, from, n) => { for (let i = from; i < from + n; i++) stepSim(sim, input(i, sim), DT); };
const opts = { seed: 'save-identity', zombies: 0, scenario: 'm2_horde8' };
const fresh = () => createSim(data, { seed: opts.seed, zombies: 0, mapId: 'homestead', loot: null, infection: null });

/** A game with plenty going on: a fight at the house, a wounded and tired player, things carried and dropped. */
function busyGame() {
  const sim = createSim(data, opts);
  const p = sim.player;
  sim.god = true; // nothing can kill you while the scene is set; it is turned off before the save
  addWound(sim, 'leftArm', 'laceration', { cause: 'zombies' });
  p.needs.thirst = 55; p.needs.tiredness = 40; p.needs.stress = 30;
  p.inv.push(makeItem(sim, 'tinned_beans', { qty: 2 }), makeItem(sim, 'bandage', { qty: 2 }), makeItem(sim, 'bread', { age: 30 }));
  updateStages(sim);
  let bashed = false, i = 0;
  for (; i < 6000 && !(bashed && sim.zombies.some((z) => z.state === 'dead')); i++) {
    stepSim(sim, input(i, sim), DT);
    if (sim.zombies.some((z) => z.state === 'bash')) bashed = true;
  }
  sim.god = false;
  sim.player.condition = sim.player.blood = 100; sim.player.health = 100; sim.player.dead = false;
  return { sim, steps: i, bashed };
}
import { updateStages } from '../src/systems/needs.js';

test('save, load, and the next 1,000 steps are identical, state for state', () => {
  const { sim: a, bashed } = busyGame();
  assert.equal(a.player.dead, false, 'the game being saved is a live one');
  assert.ok(bashed && a.zombies.some((z) => z.state === 'dead'), 'a zombie has bashed a door and another lies dead');
  // What a load cancels: queued actions, a swing, a throw.
  cancelActions(a, 'esc'); a.player.action = null; a.player.throwing = null;
  const st = wire(snapshotSim(a));
  const b = fresh();
  restoreSim(b, st);
  assert.equal(firstDiff(snapshotSim(a), snapshotSim(b)), null, 'the loaded game starts out the same');
  assert.equal(firstDiff(dump(a), dump(b)), null, 'and so does everything else in it');
  const base = a.tick;
  for (let i = 0; i < 1000; i++) {
    stepSim(a, input(base + i, a), DT);
    stepSim(b, input(base + i, b), DT);
    if (i % 100 === 99) {
      assert.equal(firstDiff(snapshotSim(a), snapshotSim(b)), null, 'after ' + (i + 1) + ' more steps');
      assert.equal(firstDiff(dump(a), dump(b)), null, 'after ' + (i + 1) + ' more steps (everything)');
    }
  }
  assert.equal(firstDiff(snapshotSim(a), snapshotSim(b)), null);
  assert.equal(firstDiff(dump(a), dump(b)), null);
  assert.ok(a.zombies.length >= 8 && a.stats.kills + a.zombies.filter((z) => z.state === 'dead').length >= 0);
});

test('every top-level key of the simulation is either saved or rebuilt, nothing in neither', () => {
  const { sim } = busyGame();
  for (const k of Object.keys(sim)) assert.ok(SAVED_KEYS.includes(k) || REBUILT_KEYS.includes(k), `sim.${k} is not in SAVED_KEYS or REBUILT_KEYS: decide whether a save needs it`);
  for (const k of SAVED_KEYS) assert.ok(k in sim || LAZY_KEYS.includes(k), `SAVED_KEYS names sim.${k}, which does not exist`);
});

// ---------------------------------------------------------------------------------------------
// The save manager: slots, backups, failed writes, export and import, bad files.
import { SaveManager } from '../src/save/saves.js';
import { createMemoryStore } from '../src/save/store.js';
import { migrate, packRecord, SaveError } from '../src/save/format.js';

const newManager = (storeOpts) => { const store = createMemoryStore(storeOpts); return { store, mgr: new SaveManager({ store, data, now: (() => { let n = 0; return () => new Date(Date.UTC(2026, 11, 14, 10, 0, n++)).toISOString(); })() }) }; };
const rejects = async (fn, kind) => { try { await fn(); } catch (e) { assert.ok(e instanceof SaveError, 'a SaveError, not ' + (e && e.stack)); assert.equal(e.kind, kind, 'kind ' + e.kind + ' (' + e.message + ')'); return; } assert.fail('should have thrown ' + kind); };
const settle = (sim) => { cancelActions(sim, 'esc'); sim.player.action = null; sim.player.throwing = null; };

test('save into a slot and load it back: same game, with a summary for the slot list', async () => {
  const { sim } = busyGame();
  const { mgr } = newManager();
  settle(sim);
  await mgr.save(2, sim, { permadeath: true });
  const slots = await mgr.slots();
  assert.deepEqual(slots.map((s) => s.status), ['empty', 'ok', 'empty']);
  const m = slots[1].meta;
  assert.equal(m.permadeath, true); assert.equal(m.seed, 'save-identity'); assert.equal(m.mapId, 'homestead');
  assert.equal(m.summary.day, 1); assert.match(m.summary.clock, /^\d\d:\d\d$/); assert.equal(m.summary.kills, sim.stats.kills);
  assert.ok(['Healthy', 'Hurt', 'Badly hurt', 'Critical'].includes(m.summary.condition));
  const loaded = await mgr.load(2);
  assert.equal(loaded.usedBackup, false);
  assert.equal(firstDiff(dump(sim), dump(loaded.sim)), null);
  assert.equal(await mgr.newestSlot(), 2);
});

test('a dead player is never saved (a permadeath save must stay deleted)', async () => {
  const { sim } = busyGame();
  const { mgr, store } = newManager();
  sim.player.dead = true;
  await rejects(() => mgr.save(1, sim, { permadeath: true }), 'write');
  assert.equal(store.rows.size, 0);
});

test('each save becomes the backup of the next; a damaged newest save falls back to the backup', async () => {
  const { sim } = busyGame();
  const { mgr, store } = newManager();
  settle(sim);
  await mgr.save(1, sim, { permadeath: false });
  const firstTick = sim.tick;
  run(sim, sim.tick, 90); settle(sim);
  await mgr.save(1, sim, { permadeath: false });
  assert.ok(store.rows.has('slot1') && store.rows.has('slot1.backup'));
  assert.equal((await mgr.load(1)).sim.tick, sim.tick);
  store.damage('slot1');
  const s = await mgr.slots();
  assert.equal(s[0].status, 'backup');
  const back = await mgr.load(1);
  assert.equal(back.usedBackup, true);
  assert.equal(back.sim.tick, firstTick, 'the one before');
  store.damage('slot1.backup');
  assert.equal((await mgr.slots())[0].status, 'damaged');
  await rejects(() => mgr.load(1), 'damaged');
  assert.ok(store.rows.has('slot1') && store.rows.has('slot1.backup'), 'nothing was deleted or overwritten');
});

test('a write that fails (storage full, refused) leaves the earlier save exactly as it was', async () => {
  const { sim } = busyGame();
  const { mgr, store } = newManager();
  settle(sim);
  await mgr.save(1, sim, { permadeath: true });
  const before = JSON.stringify([...store.rows]);
  run(sim, sim.tick, 60); settle(sim);
  store.opts.failWrites = 'full';
  await rejects(() => mgr.save(1, sim, { permadeath: true }), 'full');
  store.opts.failWrites = 'disk error';
  await rejects(() => mgr.save(1, sim, { permadeath: true }), 'write');
  assert.equal(JSON.stringify([...store.rows]), before);
  store.opts.failWrites = null; store.opts.quotaBytes = 1000;
  await rejects(() => mgr.save(1, sim, { permadeath: true }), 'full');
  assert.equal(JSON.stringify([...store.rows]), before);
  store.opts.unavailable = true;
  await rejects(() => mgr.save(1, sim, { permadeath: true }), 'unavailable');
  assert.equal(mgr.available, false);
});

test('two saves in a row queue up and both land, the later one winning', async () => {
  const { sim } = busyGame();
  const { mgr, store } = newManager();
  settle(sim);
  const p1 = mgr.save(3, sim, { permadeath: true });
  run(sim, sim.tick, 30); settle(sim);
  const p2 = mgr.save(3, sim, { permadeath: true });
  await Promise.all([p1, p2]);
  assert.equal((await mgr.load(3)).sim.tick, sim.tick);
  assert.equal((await mgr.load(3)).usedBackup, false);
  assert.ok(store.rows.has('slot3.backup'));
});

test('export, delete, import into another slot, and carry on: the same game', async () => {
  const { sim } = busyGame();
  const { mgr } = newManager();
  settle(sim);
  await mgr.save(1, sim, { permadeath: false });
  const file = await mgr.exportSlot(1);
  assert.match(file.filename, /^long-dry-slot1-day1-\d{4}\.json$/);
  await mgr.remove(1);
  assert.equal((await mgr.slots())[0].status, 'empty');
  await rejects(() => mgr.load(1), 'empty');
  const meta = await mgr.importText(file.text, 2);
  assert.equal(meta.seed, 'save-identity');
  const loaded = await mgr.load(2);
  assert.equal(firstDiff(dump(sim), dump(loaded.sim)), null);
  assert.equal(loaded.meta.permadeath, false);
});

test('bad imports are refused with the right reason and change nothing', async () => {
  const { sim } = busyGame();
  const { mgr, store } = newManager();
  settle(sim);
  await mgr.save(1, sim, { permadeath: true });
  const good = JSON.parse((await mgr.exportSlot(1)).text);
  const before = JSON.stringify([...store.rows]);
  const tweak = (fn) => { const f = JSON.parse(JSON.stringify(good)); fn(f); return JSON.stringify(f); };
  const resign = (f) => { f.checksum = checksum(f.text); };   // a file that is whole, but wrong in what it says
  const cases = [
    ['not JSON', '{"game": "the-long', 'badFile'],
    ['nonsense', 'hello', 'badFile'],
    ['another game\'s file', tweak((f) => { f.game = 'other'; }), 'badFile'],
    ['no text', tweak((f) => { delete f.text; }), 'badFile'],
    ['edited by hand (checksum)', tweak((f) => { f.text = f.text.replace('"tick":', '"tick":1'); }), 'damaged'],
    ['cut short', tweak((f) => { f.text = f.text.slice(0, 5000); }), 'damaged'],
    ['from a newer game', tweak((f) => { const p = JSON.parse(f.text); p.format = 99; f.text = JSON.stringify(p); resign(f); }), 'newer'],
    ['for a map this game lacks', tweak((f) => { const p = JSON.parse(f.text); p.meta.mapId = 'nowhere'; f.text = JSON.stringify(p); resign(f); }), 'map'],
    ['whole but missing the zombies', tweak((f) => { const p = JSON.parse(f.text); delete p.state.zombies; f.text = JSON.stringify(p); resign(f); }), 'damaged'],
    ['whole but missing the slot summary', tweak((f) => { const p = JSON.parse(f.text); delete p.meta.summary; f.text = JSON.stringify(p); resign(f); }), 'damaged'],
    ['whole but made for a different town', tweak((f) => { const p = JSON.parse(f.text); p.meta.world = 'other-town'; f.text = JSON.stringify(p); resign(f); }), 'version'],
    ['whole but wrong door count', tweak((f) => { const p = JSON.parse(f.text); p.state.doors.pop(); f.text = JSON.stringify(p); resign(f); }), 'damaged'],
  ];
  for (const [name, file, kind] of cases) {
    await rejects(() => mgr.importText(file, 1), kind).catch((e) => { throw new Error(name + ': ' + e.message); });
    assert.equal(JSON.stringify([...store.rows]), before, name + ' changed the slot');
  }
});

test('older formats are brought up to date by their migrations, in order; newer ones are refused', () => {
  const calls = [];
  const migrations = { 1: (p) => { calls.push(1); p.state.explored = null; }, 2: (p) => { calls.push(2); p.meta.markers = []; } };
  const p = migrate({ format: 1, meta: {}, state: {} }, migrations, 3);
  assert.deepEqual(calls, [1, 2]); assert.equal(p.format, 3); assert.deepEqual(p.meta.markers, []);
  assert.throws(() => migrate({ format: 1, meta: {}, state: {} }, { 1: () => {} }, 3), (e) => e.kind === 'damaged');
  assert.throws(() => migrate({ format: 4, meta: {}, state: {} }, migrations, 3), (e) => e.kind === 'newer');
  assert.throws(() => migrate({ format: 0, meta: {}, state: {} }, migrations, 3), (e) => e.kind === 'badFile');
  assert.equal(migrate({ format: 3, meta: {}, state: {} }, migrations, 3).format, 3);
});

test('the encoder keeps NaN, Infinity, Maps and typed arrays, and refuses what it cannot keep', () => {
  const v = { a: NaN, b: Infinity, c: -Infinity, d: new Map([['x', { y: 1 }], [2, [3]]]), e: new Uint8Array([1, 2, 255]), f: new Int16Array([-5, 300]), g: [1, undefined, null], h: 'text', i: { nested: { deep: true } } };
  const back = decode(JSON.parse(JSON.stringify(encode(v))));
  assert.ok(Number.isNaN(back.a)); assert.equal(back.b, Infinity); assert.equal(back.c, -Infinity);
  assert.deepEqual([...back.d], [['x', { y: 1 }], [2, [3]]]);
  assert.deepEqual([...back.e], [1, 2, 255]); assert.ok(back.f instanceof Int16Array); assert.deepEqual([...back.f], [-5, 300]);
  assert.deepEqual(back.g, [1, undefined, null]); assert.deepEqual(back.i, { nested: { deep: true } });
  assert.throws(() => encode({ f() {} }), /Cannot save a function at state\.f/);
  assert.throws(() => encode({ d: new Date() }), /Cannot save a Date/);
  assert.throws(() => encode({ $bad: 1 }), /\$/);
  assert.notEqual(checksum('abc'), checksum('abd'));
  assert.equal(checksum('abc'), checksum('abc'));
});

test('a zombie bashing a door is still bashing the real door after a load, and a body keeps its loot', async () => {
  const sim = createSim(data, opts);
  sim.god = true;
  let found = null;
  for (let i = 0; i < 6000 && !found; i++) { stepSim(sim, input(i, sim), DT); found = sim.zombies.find((z) => z.state === 'bash' && z.bash && z.bash.ref); }
  assert.ok(found, 'a zombie is bashing');
  const ref = found.bash.ref;
  const idx = sim.world.doors.includes(ref) ? ['door', sim.world.doors.indexOf(ref)] : ['window', sim.world.windows.indexOf(ref)];
  // A body that has been searched.
  const dead = sim.zombies.find((z) => z.state === 'dead') || (() => { const z = sim.zombies.find((q) => q.id !== found.id); z.state = 'dead'; z.health = 0; return z; })();
  const box = getContainer(sim, 'z:' + dead.id);
  box.rolled = true; box.searched = true; box.items = [makeItem(sim, 'tinned_soup'), makeItem(sim, 'bandage', { qty: 3 })];
  settle(sim);
  const b = fresh();
  restoreSim(b, wire(snapshotSim(sim)));
  const z2 = b.zombies.find((z) => z.id === found.id);
  assert.ok(z2.bash && z2.bash.ref, 'still bashing');
  assert.equal(z2.bash.ref, idx[0] === 'door' ? b.world.doors[idx[1]] : b.world.windows[idx[1]], 'the very same door in the loaded world, not a copy');
  const body = getContainer(b, 'z:' + dead.id);
  assert.equal(body.ref, b.zombies.find((z) => z.id === dead.id), 'the body is tied to the loaded zombie');
  assert.deepEqual(body.items.map((i) => [i.id, i.qty]), [['tinned_soup', 1], ['bandage', 3]]);
  assert.equal(body.searched, true);
  const hp = ref.hp;
  for (let i = 0; i < 60; i++) { stepSim(sim, input(i, sim), DT); stepSim(b, input(i, b), DT); }
  assert.equal(firstDiff(dump(sim), dump(b)), null, 'and the door they are hurting loses health in both');
  void hp;
});

test('a loaded game keeps the weapon in your hand as the very item in your inventory, and wears broken doors broken', () => {
  const { sim } = busyGame();
  const p = sim.player;
  assert.ok(p.weapon, 'a weapon in hand');
  const door = sim.world.doors.find((d) => d.kind === 'door' && d.exterior);
  door.broken = true; door.hp = 0; door.open = true; door.leafRect = null;
  settle(sim);
  const b = fresh();
  restoreSim(b, wire(snapshotSim(sim)));
  assert.equal(b.player.weapon, b.player.inv.find((i) => i.slot === 'main'), 'one item, not two');
  assert.equal(b.player.weapon.cond, p.weapon.cond);
  const d2 = b.world.doors[sim.world.doors.indexOf(door)];
  assert.equal(d2.broken, true); assert.equal(d2.leafRect, null); assert.equal(d2.open, true);
  assert.equal(b.player.queue.length, 0);
});

test('the town loads too: save and load on the Carrow Creek map', async () => {
  const sim = createSim(data, { seed: 'town-save', scenario: 'new_town', zombies: 20 });
  for (let i = 0; i < 600; i++) stepSim(sim, input(i, sim), DT);
  settle(sim);
  const { mgr } = newManager();
  await mgr.save(1, sim, { permadeath: true });
  const b = (await mgr.load(1)).sim;
  assert.equal(b.world.mapId, 'carrow');
  assert.equal(firstDiff(dump(sim), dump(b)), null);
  for (let i = 600; i < 900; i++) { stepSim(sim, input(i, sim), DT); stepSim(b, input(i, b), DT); }
  assert.equal(firstDiff(dump(sim), dump(b)), null);
});

test('a different game taking a slot does not leave the old game behind as a backup; the same game does', async () => {
  const { sim } = busyGame();
  const { mgr, store } = newManager();
  settle(sim);
  await mgr.save(1, sim, { permadeath: true, id: 'game-A' });
  run(sim, sim.tick, 30); settle(sim);
  await mgr.save(1, sim, { permadeath: true, id: 'game-A' });
  assert.ok(store.rows.has('slot1.backup'), 'the same game keeps a backup');
  assert.equal(await mgr.holds(1, 'game-A'), true); assert.equal(await mgr.holds(1, 'game-B'), false);
  const b = createSim(data, { seed: 'another', zombies: 0, mapId: 'homestead' });
  await mgr.save(1, b, { permadeath: true, id: 'game-B' });
  assert.equal(store.rows.has('slot1.backup'), false, 'game A is not left as game B\'s backup');
  assert.equal(await mgr.holds(1, 'game-B'), true);
  assert.equal((await mgr.load(1)).meta.seed, 'another');
  await mgr.save(1, b, { permadeath: true, id: 'game-B' });
  assert.ok(store.rows.has('slot1.backup'));
  assert.equal((await mgr.load(1)).sim.seedText, 'another');
});

test('removing a slot waits for a save already queued, so a save never lands after a delete', async () => {
  const { sim } = busyGame();
  const { mgr, store } = newManager();
  settle(sim);
  const saving = mgr.save(1, sim, { permadeath: true, id: 'g' });
  const removing = mgr.remove(1);
  await Promise.all([saving, removing]);
  assert.equal(store.rows.size, 0);
});

import { readFileSync } from 'node:fs';
test('a real format-1 save file still loads (and will after every later format)', async () => {
  const text = readFileSync(new URL('./fixtures/save_v1.json', import.meta.url), 'utf8');
  assert.equal(JSON.parse(text).format, 1, 'this is the old format: never regenerate it');
  const { mgr } = newManager();
  const meta = await mgr.importText(text, 3);
  assert.equal(meta.seed, 'fixture'); assert.equal(meta.mapId, 'homestead'); assert.equal(meta.permadeath, true);
  const { sim, usedBackup } = await mgr.load(3);
  assert.equal(usedBackup, false);
  assert.equal(sim.tick, 1200);
  assert.equal(+sim.clock.minutes.toFixed(2), 460);
  assert.deepEqual([+sim.player.x.toFixed(3), +sim.player.y.toFixed(3)], [63.7, 61.559]);
  assert.equal(sim.zombies.length, 8);
  assert.ok(sim.player.wounds.some((w) => w.type === 'scratch' && w.part === 'leftArm'));
  assert.deepEqual(sim.player.inv.filter((i) => ['tinned_beans', 'bandage'].includes(i.id)).map((i) => [i.id, i.qty]).sort(), [['bandage', 1], ['tinned_beans', 2]]);
  run(sim, sim.tick, 300);
  assert.equal(sim.player.dead, false);
});

// ---- The town: 250 zombies, most of them dormant, with the line crossed before and after the save ----
import { teleportPlayer } from '../src/systems/sim.js';

test('town: save, load and the next 1,000 steps are identical with zombies crossing the simulation line', () => {
  const townOpts = { seed: 'town-identity', scenario: 'new_town', zombies: 250 };
  const a = createSim(data, townOpts);
  assert.equal(a.zombies.length, 250);
  const walk = (sim, from, n, hop) => { for (let i = from; i < from + n; i++) { if (hop && i === from + n / 2) teleportPlayer(sim, hop[0], hop[1]); stepSim(sim, input(i, sim), DT); } };
  a.god = true;
  walk(a, 0, 400, [100, 140]);
  walk(a, 400, 400, [200, 124]);
  a.god = false;
  a.player.condition = a.player.blood = 100; a.player.health = 100; a.player.dead = false;
  assert.ok(a.zombies.some((z) => z.dormant) && a.zombies.some((z) => !z.dormant), 'both tiers are in play');
  cancelActions(a, 'esc'); a.player.action = null; a.player.throwing = null;
  const st = wire(snapshotSim(a));
  const b = createSim(data, { seed: townOpts.seed, scenario: 'new_town', zombies: 0 });
  restoreSim(b, st);
  assert.equal(b.zombies.length, 250);
  assert.equal(firstDiff(snapshotSim(a), snapshotSim(b)), null, 'the loaded town starts out the same');
  assert.equal(firstDiff(dump(a), dump(b)), null, 'and so does everything else in it');
  const base = a.tick;
  for (let i = 0; i < 1000; i++) {
    if (i === 500) { teleportPlayer(a, 150, 100); teleportPlayer(b, 150, 100); }
    stepSim(a, input(base + i, a), DT);
    stepSim(b, input(base + i, b), DT);
    if (i % 125 === 124) {
      assert.equal(firstDiff(snapshotSim(a), snapshotSim(b)), null, 'after ' + (i + 1) + ' more steps');
      assert.equal(firstDiff(dump(a), dump(b)), null, 'after ' + (i + 1) + ' more steps (everything)');
    }
  }
  assert.ok(a.zombies.some((z) => z.dormant));
});

test('a real format-2 save file (a game in the town, with a map, markers and a crowd) still loads', async () => {
  const text = readFileSync(new URL('./fixtures/save_v2.json', import.meta.url), 'utf8');
  assert.equal(JSON.parse(text).format, 2, 'this is format 2: never regenerate it once format 3 exists');
  const { mgr } = newManager();
  const meta = await mgr.importText(text, 2);
  assert.equal(meta.seed, 'fixture'); assert.equal(meta.mapId, 'carrow'); assert.equal(meta.permadeath, true);
  const { sim, usedBackup } = await mgr.load(2);
  assert.equal(usedBackup, false);
  assert.equal(sim.tick, 1200);
  assert.equal(sim.zombies.length, 60);
  assert.ok(sim.zombies.some((z) => z.dormant) && sim.zombies.some((z) => !z.dormant), 'both tiers came back');
  assert.ok(sim.explored.reduce((n, v) => n + v, 0) > 500, 'the explored ground came back');
  assert.deepEqual(sim.markers.map((m) => [m.note, m.shape]), [['Tools here', 'circle'], ['Foodmart', 'square']]);
  assert.ok(sim.known.length > 0);
  run(sim, sim.tick, 300);
  assert.equal(sim.player.dead, false);
});

test('after a fall-back load the next save does not push the good backup out, and the damaged one is not kept as a backup', async () => {
  const { sim } = busyGame();
  const { mgr, store } = newManager();
  settle(sim);
  const game = { permadeath: false, id: 'g' };
  await mgr.save(1, sim, game);
  const firstTick = sim.tick;
  run(sim, sim.tick, 60); settle(sim);
  await mgr.save(1, sim, game);
  store.damage('slot1');
  const back = await mgr.load(1);
  assert.equal(back.usedBackup, true);
  const loaded = { permadeath: false, id: 'g', saveSeq: back.meta.seq };
  run(back.sim, back.sim.tick, 30); settle(back.sim);
  await mgr.save(1, back.sim, loaded);
  const slots = await mgr.slots();
  assert.equal(slots[0].status, 'ok', 'the new save is whole');
  assert.equal(JSON.parse(store.rows.get('slot1.backup').text).state.tick, firstTick, 'the good backup is still the one it was');
  store.damage('slot1');
  assert.equal((await mgr.load(1)).sim.tick, firstTick, 'and it still loads');
});

test('a second tab that loaded the same game cannot overwrite what the first has saved since', async () => {
  const { sim } = busyGame();
  const { mgr } = newManager();
  settle(sim);
  await mgr.save(1, sim, { permadeath: false, id: 'g' });
  const a = await mgr.load(1), b = await mgr.load(1);
  const tabA = { permadeath: false, id: 'g', saveSeq: a.meta.seq }, tabB = { permadeath: false, id: 'g', saveSeq: b.meta.seq };
  run(b.sim, b.sim.tick, 60); settle(b.sim);
  await mgr.save(1, b.sim, tabB);
  await rejects(() => mgr.save(1, a.sim, tabA), 'conflict');
  const now = await mgr.load(1);
  assert.equal(now.sim.tick, b.sim.tick, 'tab B\'s progress is what is in the slot');
  // Tab B can carry on saving; tab A, after loading the slot again, can too.
  await mgr.save(1, b.sim, tabB);
  const a2 = await mgr.load(1);
  await mgr.save(1, a2.sim, { permadeath: false, id: 'g', saveSeq: a2.meta.seq });
});

test('a save is only put back onto the town it was made in', async () => {
  const { sim } = busyGame();
  const { mgr, store } = newManager();
  settle(sim);
  await mgr.save(1, sim, { permadeath: false, id: 'g' });
  const rec = store.rows.get('slot1');
  const p = JSON.parse(rec.text); p.meta.world = 'a-different-town';
  const text = JSON.stringify(p);
  store.rows.set('slot1', { ...rec, text, checksum: checksum(text) });
  await rejects(() => mgr.load(1), 'version');
  assert.equal((await mgr.slots())[0].status, 'ok', 'it is left in the slot');
  assert.ok((await mgr.exportSlot(1)).text.length > 1000, 'and can still be exported');
});

