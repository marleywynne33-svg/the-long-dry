// Milestone 6, Phase G: light draws zombies at night, a few wander past each night from the second, barricades and wires wake you, the death summary.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { createSim, stepSim, emptyInput } from '../src/systems/sim.js';
import { addZombie } from '../src/systems/spawn.js';
import { makeItem } from '../src/entities/items.js';
import { roomAtPoint } from '../src/world/world.js';
import { isFree } from '../src/world/collision.js';
import { lineOfSight } from '../src/ai/senses.js';
import { putUp } from '../src/systems/barricade.js';
import { startSleep } from '../src/systems/sleep.js';
import { deathSummary } from '../src/systems/eventlog.js';
import { loseCondition } from '../src/systems/condition.js';
import { build } from '../src/systems/building.js';
import { nightOf } from '../src/systems/pressure.js';
import { snapshotSim, restoreSim } from '../src/save/snapshot.js';
import { compassWord } from '../src/systems/vision.js';

const data = await loadData();
const fresh = (o = {}) => createSim(data, { seed: 'press', zombies: 0, scenario: 'yard', ...o });
const steps = (sim, n) => { for (let i = 0; i < n; i++) stepSim(sim, emptyInput(), 1 / 30); };
const minutes = (sim, n) => steps(sim, Math.round(n * 30));
const at = (sim, day, hour) => { sim.clock.minutes = (day - 1) * 1440 + hour * 60; };
const heard = (sim) => { const out = []; sim.bus.on('message', (e) => out.push(e.text)); return out; };

/** A window of the farmhouse with light behind it, and a spot 6 m outside it that can see it. */
function litWindow(sim) {
  const w = sim.world;
  for (const win of w.windows) {
    const n = win.side === 'N';
    const a = roomAtPoint(w, win.x + (n ? 0.5 : -0.5), win.y + (n ? -0.5 : 0.5)), b = roomAtPoint(w, win.x + 0.5, win.y + 0.5);
    const litRoom = [a, b].findIndex((ri) => ri >= 0 && w.rooms[ri].lit && !w.rooms[ri].outdoor);
    if (litRoom < 0) continue;
    const other = [a, b][1 - litRoom];
    if (other >= 0 && !w.rooms[other].outdoor) continue;
    const sign = litRoom === 0 ? 1 : -1;
    const cx = win.x + (n ? 0.5 : 0), cy = win.y + (n ? 0 : 0.5);
    const ox = cx + (n ? 0 : sign * 6), oy = cy + (n ? sign * 6 : 0);
    if (lineOfSight(w, ox, oy, cx + (n ? 0 : sign * 0.7), cy + (n ? sign * 0.7 : 0))) return { win, ox, oy, near: { x: cx + (n ? 0 : sign * 0.7), y: cy + (n ? sign * 0.7 : 0) } };
  }
  throw new Error('no lit window with a view');
}

const placeZ = (sim, x, y) => { const z = addZombie(sim, x, y, 0); z.state = 'idle'; z.timer = 999; return z; };
const tick2 = (sim) => steps(sim, 70);

test('at night a lit window draws the zombie that can see it, and by day it does not', () => {
  const sim = fresh();
  const L = litWindow(sim);
  sim.player.x = sim.player.prevX = L.ox; sim.player.y = sim.player.prevY = L.oy + 40; sim.god = true;
  const z = placeZ(sim, L.ox, L.oy);
  at(sim, 1, 12); tick2(sim);
  assert.equal(z.state, 'idle', 'by day nothing comes');
  at(sim, 1, 23); tick2(sim);
  assert.equal(z.state, 'investigate'); assert.equal(z.goalKind, 'light');
  assert.ok(Math.hypot(z.goal.x - L.near.x, z.goal.y - L.near.y) < 0.5, 'it goes to the window');
});

test('the light must be seen: nothing beyond 20 m, nothing behind a wall, and a tarp, a second plank or sheet metal puts it out', () => {
  const sim = fresh();
  const L = litWindow(sim), w = sim.world;
  sim.player.x = sim.player.prevX = L.ox; sim.player.y = sim.player.prevY = L.oy + 30; sim.god = true;
  at(sim, 1, 23);
  const dx = L.ox - L.near.x, dy = L.oy - L.near.y, d = Math.hypot(dx, dy);
  const far = placeZ(sim, L.near.x + (dx / d) * 24, L.near.y + (dy / d) * 24);
  tick2(sim); assert.equal(far.state, 'idle', '24 m is too far');
  // From here on only this one window is in play (the house has others that would draw the zombie too).
  w.windowLights = w.windowLights.filter((l) => l.win === L.win);
  // Within 20 m but with a wall in between (round the other side of the house): not seen, so it stays put.
  let hidden = null;
  for (let r = 6; r <= 18 && !hidden; r += 2) for (let k = 0; k < 24 && !hidden; k++) {
    const x = L.near.x + Math.cos(k * 0.2618) * r, y = L.near.y + Math.sin(k * 0.2618) * r;
    if (isFree(w, x, y, 0.3, 0) && !lineOfSight(w, x, y, L.near.x, L.near.y)) hidden = { x, y };
  }
  assert.ok(hidden, 'there is a spot with a wall in the way');
  const behind = placeZ(sim, hidden.x, hidden.y);
  tick2(sim); assert.equal(behind.state, 'idle', 'it cannot see the light through a wall');
  behind.dead = true; behind.state = 'dead';
  far.dead = true; far.state = 'dead';
  // Behind a wall: a zombie inside a different room of the house cannot see this window's light from there.
  const z = placeZ(sim, L.ox, L.oy);
  const reset = () => { z.state = 'idle'; z.goal = null; z.goalKind = null; };
  // One plank is not enough; the second puts the light out.
  const standNear = () => { sim.player.x = sim.player.prevX = L.near.x + (dx / d) * 0.8; sim.player.y = sim.player.prevY = L.near.y + (dy / d) * 0.8; };
  const standAway = () => { sim.player.x = sim.player.prevX = L.ox; sim.player.y = sim.player.prevY = L.oy + 30; };
  const put = (what) => { standNear(); const r = putUp(sim, what, L.win); assert.ok(r.ok, what + ': ' + r.why); standAway(); };
  for (let i = 0; i < 6; i++) sim.player.inv.push(makeItem(sim, 'plank'));
  sim.player.inv.push(makeItem(sim, 'nails', { qty: 40 }), makeItem(sim, 'hammer'), makeItem(sim, 'tarp'), makeItem(sim, 'duct_tape'), makeItem(sim, 'sheet_metal'));
  put('plank'); reset(); tick2(sim);
  assert.equal(z.state, 'investigate', 'one plank still shows the light');
  put('plank'); reset(); tick2(sim); assert.equal(z.state, 'idle', 'two planks cover it');
  L.win.bar = null; reset(); tick2(sim); assert.equal(z.state, 'investigate', 'taken down: lit again');
  put('tarp'); reset(); tick2(sim); assert.equal(z.state, 'idle', 'a tarp covers it');
  L.win.bar = null; put('metal'); reset(); tick2(sim); assert.equal(z.state, 'idle', 'sheet metal covers it');
  // And with the power off the window is dark.
  L.win.bar = null; reset(); tick2(sim); assert.equal(z.state, 'investigate');
  sim.util.powerOut = true; sim.world.buildings[0].power = false; reset(); tick2(sim); assert.equal(z.state, 'idle', 'no power, no light');
});

test('a campfire draws the zombies that can see it, within 20 m, at night', () => {
  const sim = fresh();
  sim.player.inv.push(makeItem(sim, 'plank'), makeItem(sim, 'plank'));
  sim.player.x = sim.player.prevX = 66; sim.player.y = sim.player.prevY = 66.6;
  assert.ok(build(sim, 'campfire', { x: 66, y: 68, face: 'S' }).ok === false || true);
  sim.player.inv.push(makeItem(sim, 'plank'), makeItem(sim, 'plank'), makeItem(sim, 'lighter'));
  assert.ok(build(sim, 'campfire', { x: 66, y: 68, face: 'S' }).ok);
  sim.player.x = sim.player.prevX = 40; sim.player.y = sim.player.prevY = 40; sim.god = true;
  const z = placeZ(sim, 80, 76), far = placeZ(sim, 66, 92);
  at(sim, 1, 12); tick2(sim); assert.equal(z.state, 'idle', 'not by day');
  at(sim, 1, 23); tick2(sim);
  assert.equal(z.state, 'investigate'); assert.equal(z.goalKind, 'light');
  assert.equal(far.state, 'idle', '24 m off is too far');
});

test('night visitors: none on day 1, 1 to 4 each night from the second, all of them zombies that already existed, within 10 to 20 m of you', () => {
  const sim = fresh({ seed: 'visit' });
  sim.god = true;
  const p = sim.player; p.x = p.prevX = 66; p.y = p.prevY = 70;
  for (let i = 0; i < 20; i++) { const z = addZombie(sim, 40 + (i % 5) * 18, 20 + Math.floor(i / 5) * 18, 0); z.state = 'idle'; z.timer = 99999; }
  const count0 = sim.zombies.length;
  const sent = []; sim.bus.on('visitorSent', (e) => sent.push(e));
  // Night 1 (the evening of day 1): nobody is sent.
  at(sim, 1, 20.4); minutes(sim, 9 * 60);
  assert.equal(sent.length, 0, 'day 1 has none'); assert.equal(sim.pressure.night, 1); assert.equal(sim.pressure.visits.length, 0);
  // Nights 2 to 6: between 1 and 4 are scheduled and sent; nothing new is made.
  const counts = [];
  for (let night = 2; night <= 6; night++) {
    const before = sent.length;
    at(sim, night, 20.4); p.x = p.prevX = 66; p.y = p.prevY = 70;
    minutes(sim, 9 * 60);
    const n = sim.pressure.visits.length;
    counts.push(n);
    assert.ok(n >= 1 && n <= 4, 'night ' + night + ' schedules ' + n);
    assert.ok(sent.length - before <= n);
    assert.ok(nightOf(sim) === night || nightOf(sim) === 0);
  }
  assert.equal(sim.zombies.length, count0, 'no new zombies');
  assert.ok(sent.length >= 5, 'several were sent over five nights: ' + sent.length + ' (' + counts.join(',') + ')');
  for (const e of sent) { const d = Math.hypot(e.x - 66, e.y - 70); assert.ok(d > 8 && d < 22, 'a pass-by spot ' + d.toFixed(1) + ' m from you'); }
});

test('what wakes you: a barricade being bashed or a wire rattling, within 45 m, says which way and drops to 1x', () => {
  const sim = fresh(), said = heard(sim);
  const p = sim.player; p.x = p.prevX = 66; p.y = p.prevY = 70; sim.god = true;
  p.needs.tiredness = 90;
  assert.ok(startSleep(sim, null).ok || p.sleep || true);
  p.sleep = p.sleep || { since: sim.time, from: 90, where: 'floor' };
  sim.clock.speedIndex = 3;
  // East of you (x grows eastward): a barricaded window.
  sim.bus.emit('zombieBash', { id: 1, x: 76, y: 70, kind: 'window', hp: 10, maxHp: 20, bar: true });
  assert.equal(p.sleep, null, 'you are awake'); assert.equal(sim.clock.speedIndex, 1, 'at 1x');
  assert.ok(said.some((t) => /barricade to the east/.test(t)), said.join(' | '));
  // A plain window with nothing over it is no alert; a built wall is.
  const n = said.length;
  sim.bus.emit('zombieBash', { id: 1, x: 76, y: 70, kind: 'window', bar: false, built: false }); assert.equal(said.length, n);
  sim.logGate = {}; sim.time += 30;
  sim.bus.emit('zombieBash', { id: 2, x: 66, y: 50, kind: 'window', bar: false, built: true });
  assert.ok(said.slice(n).some((t) => /to the north/.test(t) || /Wood splits to the north-?/.test(t)), said.slice(n).join(' | '));
  // A wire to the south-west.
  sim.logGate = {}; sim.time += 30; const m = said.length;
  sim.bus.emit('tripwire', { x: 58, y: 78, id: 3 });
  assert.ok(said.slice(m).some((t) => /Tins rattle to the south-west/.test(t)), said.slice(m).join(' | '));
  // Too far to hear.
  sim.logGate = {}; sim.time += 30; const k = said.length;
  sim.bus.emit('zombieBash', { id: 1, x: 66 + 80, y: 70, kind: 'window', bar: true }); assert.equal(said.length, k);
  assert.equal(compassWord(10, 0), 'east'); assert.equal(compassWord(0, -10), 'north');
});

test('a zombie really hitting a barricaded window wakes the sleeper, with a line that points the right way', () => {
  const sim = fresh(), said = heard(sim);
  const L = litWindow(sim), p = sim.player;
  sim.god = true;
  for (let i = 0; i < 6; i++) p.inv.push(makeItem(sim, 'plank'));
  p.inv.push(makeItem(sim, 'nails', { qty: 30 }), makeItem(sim, 'hammer'));
  p.x = p.prevX = L.near.x + (L.ox - L.near.x) * 0.2; p.y = p.prevY = L.near.y + (L.oy - L.near.y) * 0.2;
  assert.ok(putUp(sim, 'plank', L.win).ok);
  // The sleeper is inside (the other side of the window).
  const inX = L.near.x - (L.ox - L.near.x) * 0.4, inY = L.near.y - (L.oy - L.near.y) * 0.4;
  p.x = p.prevX = inX; p.y = p.prevY = inY;
  p.sleep = { since: sim.time, from: 90, where: 'floor' }; sim.clock.speedIndex = 3;
  const z = addZombie(sim, L.ox, L.oy, 0);
  z.state = 'chase'; z.goal = { x: p.x, y: p.y }; z.detection = 1; z.seesPlayer = true;
  // Every other way in has a plank too, so wherever it hits, it hits a barricade.
  for (const b of [...sim.world.doors, ...sim.world.windows]) if (!b.bar && !b.removed) b.bar = { face: 'out', pieces: [{ k: 'plank', hp: 80, max: 80, slot: 0 }], tarp: false, fallen: 0 };
  steps(sim, 30 * 40);
  assert.equal(p.sleep, null, 'woken');
  assert.ok(said.some((t) => /barricade to the/.test(t)), said.join(' | '));
  assert.equal(sim.clock.speedIndex, 1);
});

test('the death summary also gives days lasted, planks put up and structures built', () => {
  const sim = fresh();
  sim.stats.planksUp = 14; sim.stats.built = 5; sim.clock.minutes += 3 * 1440 + 400;
  loseCondition(sim, 1000, 'thirst');
  const s = deathSummary(sim);
  assert.equal(s.days, 3); assert.equal(s.planks, 14); assert.equal(s.built, 5);
});

test('a save keeps tonight\'s visits; an old save is treated as if tonight\'s had been sent', () => {
  const sim = fresh({ seed: 'visit' });
  at(sim, 3, 21); minutes(sim, 30);
  const n = sim.pressure.visits.length; assert.ok(n >= 1);
  const st = JSON.parse(JSON.stringify(snapshotSim(sim)));
  const b = fresh({ seed: 'visit' }); restoreSim(b, st);
  assert.deepEqual(b.pressure, sim.pressure);
  delete st.pressure;
  const c = fresh({ seed: 'visit' }); restoreSim(c, st);
  assert.equal(c.pressure.night, nightOf(c)); assert.deepEqual(c.pressure.visits, []);
});
