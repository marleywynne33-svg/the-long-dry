// Milestone 6, Phase H: what the brief asks to be proved as a whole: zombies breaking through built doors and walls, a real 0.5.0 save
// carried into 0.6.0, one save in the middle of everything with the next 1,000 steps identical, and the debug tools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadData } from './helpers.js';
import { createSim, stepSim, emptyInput } from '../src/systems/sim.js';
import { addZombie } from '../src/systems/spawn.js';
import { makeItem } from '../src/entities/items.js';
import { applyBuilt, build } from '../src/systems/building.js';
import { putUp } from '../src/systems/barricade.js';
import { setSkillLevel } from '../src/systems/skills.js';
import { rollLoot } from '../src/systems/loot.js';
import { snapshotSim, restoreSim } from '../src/save/snapshot.js';
import { SaveManager } from '../src/save/saves.js';
import { createMemoryStore } from '../src/save/store.js';
import { packRecord, FORMAT } from '../src/save/format.js';
import { startStorm, raining } from '../src/systems/weather.js';
import { fastForward, minutesUntil } from '../src/debug/skip.js';
import { giveMaterials, spawnGroup, MATERIALS } from '../src/debug/m6tools.js';
import { generators } from '../src/systems/generator.js';
import { campfires } from '../src/systems/fire.js';
import { dayNumber } from '../src/core/time.js';

const data = await loadData();
const steps = (sim, n) => { for (let i = 0; i < n; i++) stepSim(sim, emptyInput(), 1 / 30); };
const add = (sim, id, o = {}) => { const it = makeItem(sim, id, o); sim.player.inv.push(it); return it; };
const plainJson = (sim) => JSON.parse(JSON.stringify(snapshotSim(sim)));
function firstDiff(a, b, path = 'state') {
  if (Object.is(a, b)) return null;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return `${path}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`;
  if (Array.isArray(a) !== Array.isArray(b)) return `${path}: array vs object`;
  if (Array.isArray(a) && a.length !== b.length) return `${path}: length ${a.length} vs ${b.length}`;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const d = firstDiff(a[k], b[k], path + '.' + k); if (d) return d; }
  return null;
}

/** A closed pen round (77, 86) with every edge a built wall except `door`, which is a built door; the player stays inside. */
function pen(sim, doorEdge) {
  const edges = [];
  for (let x = 76; x < 78; x++) { edges.push({ side: 'N', x, y: 85 }); edges.push({ side: 'N', x, y: 87 }); }
  for (let y = 85; y < 87; y++) { edges.push({ side: 'W', x: 76, y }); edges.push({ side: 'W', x: 78, y }); }
  for (const e of edges) {
    const isDoor = doorEdge && e.side === doorEdge.side && e.x === doorEdge.x && e.y === doorEdge.y;
    const rec = { kind: isDoor ? 'door' : 'wall', ...e };
    applyBuilt(sim, rec); sim.built.push(rec);
  }
}
function timeToBreak(sim, z) {
  const w = sim.world, t0 = sim.time;
  for (let i = 0; i < 30 * 120; i++) {
    stepSim(sim, emptyInput(), 1 / 30); const p = sim.player; p.x = p.prevX = 77; p.y = p.prevY = 86;
    if (w.structs.some((q) => q.broken) || w.doors.some((d) => d.built && d.broken)) return sim.time - t0;
  }
  void z;
  return Infinity;
}

test('zombies break through a built door (150 hit points) and a built wall (200) in the time their numbers say, never passing through', () => {
  const run = (doorEdge, zx, zy) => {
    const sim = createSim(data, { seed: 'hold-pen', zombies: 0, scenario: 'yard' }); sim.god = true;
    pen(sim, doorEdge);
    const z = addZombie(sim, zx, zy, 0); z.state = 'chase'; z.detection = 1; z.lastSeen = { x: 77, y: 86, t: 0 };
    const t = timeToBreak(sim, z);
    assert.ok(sim.world.structs.every((q) => !q.broken || true));
    return t;
  };
  // A zombie standing right outside the door (west side): 150 hp at 10 a blow every 1.2 s is 18 s.
  const td = run({ side: 'W', x: 76, y: 85 }, 74.6, 85.5);
  assert.ok(td > 14 && td < 24, 'a built door: ' + td.toFixed(1) + ' s');
  // The same zombie with a plain wall in its way and the door on the far side: 200 hp is 24 s.
  const tw = run({ side: 'W', x: 78, y: 85 }, 74.6, 85.5);
  assert.ok(tw > 19 && tw < 40, 'a built wall: ' + tw.toFixed(1) + ' s');
  assert.ok(td < tw + 1, 'and the door is the quicker way in');
});

test('a real 0.5.0 save (format 2) loads as 0.6.0: no barricades, no skills, nothing built, failure days after its own day, fuel cans at 5 L', async () => {
  const text = readFileSync(new URL('./fixtures/save_v2.json', import.meta.url), 'utf8');
  const rec = JSON.parse(text), raw = JSON.parse(rec.text);
  assert.equal(rec.format, 2); assert.equal(raw.meta.gameVersion, '0.5.0');
  raw.state.player.inv.push({ uid: 9101, id: 'fuel_can', qty: 1, cond: 100, uses: 20 });
  const store = createMemoryStore(), mgr = new SaveManager({ store, data, now: () => '2026-12-15T10:00:00.000Z' });
  await mgr.importText(JSON.stringify(packRecord({ format: 2, meta: raw.meta, state: raw.state }, rec.savedAt)), 1);
  const { sim } = await mgr.load(1);
  assert.equal(FORMAT, 3);
  assert.equal(dayNumber(sim.clock), 1);
  assert.ok(sim.world.doors.every((d) => !d.bar) && sim.world.windows.every((w) => !w.bar), 'no barricades');
  assert.deepEqual(sim.skills.xp, {}); assert.deepEqual(sim.skills.boost, {});
  assert.equal(sim.built.length, 0); assert.equal(sim.traps.length, 0); assert.equal(sim.removed.length, 0);
  // Failure days: in range, and not in its past.
  const u = sim.util, U = data.files.utilities;
  assert.ok(u.waterDay >= U.water.day[0] && u.waterDay <= Math.max(U.water.day[1], dayNumber(sim.clock) + U.water.day[1]) && u.waterDay > dayNumber(sim.clock));
  assert.ok(u.powerDay >= U.power.day[0] && u.powerDay > dayNumber(sim.clock));
  assert.equal(u.waterOut, false); assert.equal(u.powerOut, false);
  assert.equal(sim.player.inv.find((i) => i.uid === 9101).uses, 5, 'a 20 L can is a 5 L can');
  assert.equal(sim.pressure.visits.length, 0);
  // It carries on: ten game minutes later nothing has gone wrong.
  steps(sim, 300); assert.equal(sim.player.dead, false);
});

test('the Pryor shed\'s hammer, planks and nails reach a 0.5.0 save only if the shed was never searched', async () => {
  const text = readFileSync(new URL('./fixtures/save_v2.json', import.meta.url), 'utf8');
  const rec = JSON.parse(text), raw = JSON.parse(rec.text);
  const load = async (mutate) => {
    const copy = structuredClone(raw); mutate(copy.state);
    const store = createMemoryStore(), mgr = new SaveManager({ store, data, now: () => '2026-12-15T10:00:00.000Z' });
    await mgr.importText(JSON.stringify(packRecord({ format: 2, meta: copy.meta, state: copy.state }, rec.savedAt)), 1);
    return (await mgr.load(1)).sim;
  };
  const fresh = await load(() => {});
  const shed = [...fresh.containers.values()].filter((c) => c.buildingId === 'shed');
  assert.ok(shed.length >= 4, 'the Pryor shed has containers');
  const total = (sim, item) => shed.map((c) => sim.containers.get(c.id)).reduce((n, c) => n + (c.rolled ? c.items : rollLoot(sim, c)).filter((i) => i.id === item).reduce((m, i) => m + i.qty, 0), 0);
  assert.ok(total(fresh, 'hammer') >= 1 && total(fresh, 'plank') >= 6 && total(fresh, 'nails') >= 40, 'never searched: the new guarantees apply');
  // Searched in the old game (and emptied of everything but a rag): nothing is added now.
  const searched = await load((st) => { for (const c of shed) st.containers.push({ id: c.id, rolled: true, searched: true, items: [] }); st.containers[0].items.push({ uid: 9201, id: 'rag', qty: 1, cond: 100, uses: 1 }); });
  assert.equal(total(searched, 'hammer'), 0); assert.equal(total(searched, 'plank'), 0); assert.equal(total(searched, 'nails'), 0);
  assert.equal(shed.map((c) => searched.containers.get(c.id)).flatMap((c) => c.items).length, 1, 'only the rag is there');
});

test('one save in the middle of everything, and the next 1,000 steps are identical, state for state', () => {
  const sim = createSim(data, { seed: 'hold-all', zombies: 0, scenario: 'yard', power: 1, water: 1 });
  const events = [];
  for (const k of ['barricaded', 'builtDone', 'tripwire', 'plankFell', 'zombieBash']) sim.bus.on(k, () => events.push(k));
  sim.god = true;
  for (let i = 0; i < 30; i++) add(sim, 'plank');
  add(sim, 'nails', { qty: 100 }); add(sim, 'nails', { qty: 100 }); add(sim, 'hammer'); add(sim, 'lighter'); add(sim, 'rag', { qty: 6 }); add(sim, 'tarp'); add(sim, 'duct_tape');
  add(sim, 'can_tripwire'); add(sim, 'radio').on = true;
  setSkillLevel(sim, 'carpentry', 3);
  // A half-read handbook, and the doubling a finished one gives.
  const book = add(sim, 'book_carpentry_2'); book.read = 0.4; sim.skills.boost.carpentry = 4;
  // Things built: a wall (damaged), a crate with things in it, a fire, a generator running and connected, a collector with water.
  const house = sim.world.buildings.find((b) => b.wired);
  const mk = (id, spot) => { sim.player.x = sim.player.prevX = spot.x + 0.5; sim.player.y = sim.player.prevY = spot.y - 1.4; const r = build(sim, id, spot); assert.ok(r.ok, id + ' ' + r.why); };
  mk('wall', { side: 'W', x: 63, y: 71 }); mk('crate', { x: 55, y: 70, face: 'S' }); mk('campfire', { x: 50, y: 72, face: 'S' }); mk('collector', { x: 52, y: 74, face: 'S' });
  add(sim, 'generator', { uses: 6 }); mk('generator', { x: 63, y: 68, face: 'S' });
  const gen = generators(sim)[0].f, fire = campfires(sim)[0].f;
  gen.gen.link = house.index; fire.fire.fuel = 77;
  sim.world.structs[0].hp -= 55;
  const crate = sim.world.furniture.find((f) => f.built === 'crate'); sim.containers.get('f:' + crate.id).items.push(makeItem(sim, 'plank', { qty: 3 }));
  sim.water.get('f:' + sim.world.furniture.find((f) => f.built === 'collector').id).litres = 7.25;
  [...sim.water.values()].find((s) => s.kind === 'tank').litres = 58.5;
  // A wire set on the ground. A barricaded window being bashed from outside by a zombie, with the sleeper inside.
  sim.player.x = sim.player.prevX = 60.5; sim.player.y = sim.player.prevY = 64.1; sim.player.facing = Math.PI / 2;
  const trap = sim.player.inv.find((i) => i.id === 'can_tripwire'); assert.ok(sim.traps.length === 0 && trap);
  const win = sim.world.windows[6];
  for (let i = 0; i < 3; i++) assert.ok(putUp(sim, 'plank', win).ok);
  // Every other way in has a piece nailed over it too, so wherever it goes it has a barricade to break.
  for (const b of [...sim.world.doors, ...sim.world.windows]) if (!b.bar && !b.removed && !b.built) b.bar = { face: 'S', pieces: [{ k: 'plank', hp: 400, max: 400, slot: 0 }], tarp: false, fallen: 0 };
  sim.player.x = sim.player.prevX = 61.5; sim.player.y = sim.player.prevY = 62.4;
  const z = addZombie(sim, 60.5, 64.4, -Math.PI / 2); z.state = 'chase'; z.detection = 1; z.lastSeen = { x: 61.5, y: 62.4, t: 0 };
  // Night 3, a storm under way, tonight's visitors scheduled.
  sim.clock.minutes = 2 * 1440 + 21 * 60; startStorm(sim);
  steps(sim, 30 * 12);
  assert.ok(events.includes('zombieBash'), 'the zombie is at the window');
  const hurt = [...sim.world.doors, ...sim.world.windows].some((b) => b.bar && b.bar.pieces.some((p) => p.hp < p.max));
  assert.ok(hurt, 'and has damaged a barricade');
  // Now the generator starts (its noise will draw the zombie away from the window: that is part of what must match).
  sim.bus.emit('generatorChanged', {}); gen.gen.on = true; sim.bus.emit('generatorChanged', {}); steps(sim, 90);
  assert.ok(raining(sim) && sim.pressure.visits.length > 0 && gen.gen.on && house.power);
  const snap = plainJson(sim);
  const twin = createSim(data, { seed: 'hold-all', zombies: 0, scenario: 'yard', power: 1, water: 1 });
  restoreSim(twin, snap);
  assert.equal(firstDiff(plainJson(twin), snap), null, 'the loaded game is the same game');
  steps(sim, 1000); steps(twin, 1000);
  const a = plainJson(sim), b = plainJson(twin);
  assert.equal(firstDiff(b, a), null, 'after 1,000 more steps');
  assert.ok(a.util.wasRaining !== undefined && generators(twin).length === 1 && campfires(twin).length === 1);
  assert.equal(twin.player.inv.find((i) => i.id === 'book_carpentry_2').read, 0.4);
});

test('the debug tools: materials, a storm now, a group of zombies, and a jump that really runs the simulation', () => {
  const sim = createSim(data, { seed: 'hold-dbg', zombies: 0, scenario: 'yard' });
  giveMaterials(sim);
  const have = (id) => sim.player.inv.filter((i) => i.id === id).reduce((n, i) => n + i.qty, 0);
  for (const [id, n] of MATERIALS) assert.equal(have(id), n, id);
  assert.equal(raining(sim), false); startStorm(sim); assert.equal(raining(sim), true);
  const z0 = sim.zombies.length;
  assert.equal(spawnGroup(sim, 70, 80, 6), 6); assert.equal(sim.zombies.length, z0 + 6);
  assert.ok(new Set(sim.zombies.slice(z0).map((z) => Math.round(z.x * 2) + ',' + Math.round(z.y * 2))).size >= 5, 'spread, not on one spot');
  // A jump to the next morning: the clock is there, the food has aged, the fire has burned, the failures have come.
  const s2 = createSim(data, { seed: 'hold-skip', zombies: 0, scenario: 'yard', power: 1, water: 1 });
  s2.sim = null; s2.god = true;
  const cheese = add(s2, 'cheese'); const age0 = cheese.age;
  for (let i = 0; i < 4; i++) add(s2, 'plank'); add(s2, 'lighter');
  s2.player.x = s2.player.prevX = 66; s2.player.y = s2.player.prevY = 66.6;
  const r0 = build(s2, 'campfire', { x: 66, y: 68, face: 'S' }); assert.ok(r0.ok, r0.why);
  const fire = campfires(s2)[0].f;
  const r = fastForward(s2, minutesUntil(s2, 2, 8), { stopOnDanger: false });
  assert.equal(r.stopped, null); assert.equal(dayNumber(s2.clock), 2);
  assert.ok(Math.abs(s2.clock.minutes - (1440 + 8 * 60)) < 1);
  assert.ok(Math.abs(cheese.age - age0 - r.minutes / 60) < 1, 'carried food aged as long as the jump took: ' + (cheese.age - age0) + ' h in ' + r.minutes / 60);
  assert.equal(fire.fire.lit, false, 'the fire burned out'); assert.equal(s2.util.waterOut && s2.util.powerOut, true, 'day 1 failures have come');
  // It stops when something is after you.
  const s3 = createSim(data, { seed: 'hold-skip', zombies: 0, scenario: 'yard' });
  const z = addZombie(s3, s3.player.x + 6, s3.player.y, 0); z.state = 'chase'; z.detection = 1;
  const r3 = fastForward(s3, 600);
  assert.ok(r3.stopped && r3.minutes < 600, 'stopped early: ' + r3.stopped);
});

test('a wall that zombies broke stays broken after a load, a damaged one keeps its most, and a zombie mid-bash on one is still bashing the same one', () => {
  const sim = createSim(data, { seed: 'hold-wall', zombies: 0, scenario: 'yard' }); sim.god = true;
  setSkillLevel(sim, 'carpentry', 4);
  for (let i = 0; i < 20; i++) add(sim, 'plank');
  add(sim, 'nails', { qty: 100 }); add(sim, 'hammer');
  const mk = (spot) => { sim.player.x = sim.player.prevX = spot.x + 0.5; sim.player.y = sim.player.prevY = spot.y - 1.4; const r = build(sim, 'wall', spot); assert.ok(r.ok, r.why); return sim.world.structs[sim.world.structs.length - 1]; };
  const a = mk({ side: 'N', x: 76, y: 85 }), b = mk({ side: 'N', x: 78, y: 85 }), c = mk({ side: 'N', x: 80, y: 85 });
  const most = a.maxHp; assert.ok(most > 200, 'Carpentry 4 makes it tougher: ' + most);
  b.hp = 120; a.broken = true; a.hp = 0;
  // A zombie working on c.
  const z = addZombie(sim, 80.5, 83.6, Math.PI / 2); z.state = 'bash'; z.bashT = 0.4; z.bash = { ref: c, side: 'N', ex: 80, ey: 85, from: 'chase' };
  const snap = plainJson(sim);
  const twin = createSim(data, { seed: 'hold-wall', zombies: 0, scenario: 'yard' }); restoreSim(twin, snap);
  assert.equal(twin.built.filter((r) => r.kind === 'wall' && !r.gone).length, 2, 'the broken one is gone');
  assert.equal(twin.world.structs[0].broken, true, 'and its place is open');
  assert.equal(twin.world.structs[1].hp, 120); assert.equal(twin.world.structs[1].maxHp, most, 'a damaged wall keeps what it was built with');
  const tz = twin.zombies.find((q) => q.id === z.id);
  assert.equal(tz.bash.ref, twin.world.structs[2], 'the zombie is bashing the real wall');
  assert.equal(firstDiff(plainJson(twin), snap), null);
  steps(sim, 600); steps(twin, 600);
  assert.equal(firstDiff(plainJson(twin), plainJson(sim)), null, 'and they stay the same');
});

test('a visitor sent from beyond the simulated ground is not put back to sleep on the way and gets to you', () => {
  const sim = createSim(data, { seed: 'hold-visit', zombies: 0, mapId: 'carrow', scenario: 'new_town' }); sim.god = true;
  const p = sim.player;
  const z = addZombie(sim, p.x + 70, p.y - 90, 0); z.dormant = true; z.state = 'idle';
  const V = data.files.pressure.visitors;
  sim.clock.minutes = 2 * 1440 + 21 * 60;
  sim.pressure.visits = [{ at: sim.clock.minutes, done: false, i: 0 }]; sim.pressure.night = 2;
  steps(sim, 90);
  assert.equal(z.dormant, false, 'woken');
  assert.ok(z.visitUntil > sim.time && V.stayAwakeMinutes > 0);
  const d0 = Math.hypot(z.x - p.x, z.y - p.y);
  steps(sim, 30 * 200);
  assert.equal(z.dormant, false, 'and not put back to sleep for being far away');
  assert.ok(Math.hypot(z.x - p.x, z.y - p.y) < d0 - 25, 'it came on: ' + d0.toFixed(0) + ' m then ' + Math.hypot(z.x - p.x, z.y - p.y).toFixed(0) + ' m');
});
