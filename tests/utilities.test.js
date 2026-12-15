// Milestone 6, Phase F: power and water that fail on seeded days, radio warnings, tanks and storms, and spoilage before and after the power goes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { createSim, stepSim, emptyInput } from '../src/systems/sim.js';
import { makeItem } from '../src/entities/items.js';
import { seedToU32 } from '../src/core/random.js';
import { rollDay, minuteOnDay, stormOnDay, tankLitres } from '../src/systems/schedule.js';
import { waterBlocked, useWater, waterSource } from '../src/systems/water.js';
import { raining, noiseFactor, stormToday } from '../src/systems/weather.js';
import { refreshPower } from '../src/systems/utilities.js';
import { toggleRadio } from '../src/systems/radio.js';
import { emitNoise } from '../src/systems/noise.js';
import { rollLoot } from '../src/systems/loot.js';
import { freshness } from '../src/systems/spoil.js';
import { snapshotSim, restoreSim } from '../src/save/snapshot.js';
import { dayNumber } from '../src/core/time.js';

const data = await loadData();
const U = data.files.utilities;
const fresh = (o = {}) => createSim(data, { seed: 'util', zombies: 0, scenario: 'yard', ...o });
const minutes = (sim, n) => { for (let i = 0; i < Math.round(n * 30); i++) stepSim(sim, emptyInput(), 1 / 30); };
const messages = (sim) => { const out = []; sim.bus.on('message', (e) => out.push(e.text)); return out; };
const atDay = (sim, day, hour) => { sim.clock.minutes = (day - 1) * 1440 + hour * 60; };

test('the failure days are in range for any seed, the same every time, and not the same for every seed', () => {
  const waters = new Set(), powers = new Set();
  for (let i = 0; i < 200; i++) {
    const seed = seedToU32('seed-' + i);
    const w = rollDay(seed, 101, U.water.day), p = rollDay(seed, 102, U.power.day), s = rollDay(seed, 105, U.storm.firstDay);
    assert.ok(w >= 3 && w <= 15, 'water day ' + w); assert.ok(p >= 5 && p <= 20, 'power day ' + p); assert.ok(s >= 5 && s <= 10, 'storm day ' + s);
    assert.equal(rollDay(seed, 101, U.water.day), w);
    const at = minuteOnDay(seed, 103, w, U.water.hour);
    assert.ok(at >= (w - 1) * 1440 + 8 * 60 && at <= (w - 1) * 1440 + 20 * 60, 'the hour is in the day');
    waters.add(w); powers.add(p);
  }
  assert.ok(waters.size >= 8 && powers.size >= 10, 'the days spread across the range');
  // A game under way never has a failure in its past.
  for (let i = 0; i < 50; i++) assert.ok(rollDay(seedToU32('late-' + i), 101, U.water.day, 9) > 9);
});

test('the mains water stops on its day: taps work before it and give nothing after, the tank and creek carry on', () => {
  const sim = fresh({ water: 2 });
  const T = sim.data.files.text.utilities, said = messages(sim);
  const tap = [...sim.water.values()].find((s) => s.kind === 'tap'), tank = [...sim.water.values()].find((s) => s.kind === 'tank');
  assert.ok(tap && tank, 'the yard has a tap and a tank');
  const p = sim.player;
  const stand = (s) => { p.x = p.prevX = (s.box[0] + s.box[2]) / 2; p.y = p.prevY = s.box[3] + 0.3; };
  atDay(sim, 1, 9); minutes(sim, 2);
  assert.equal(sim.util.waterOut, false);
  stand(tap); assert.equal(waterBlocked(sim, tap, 'drinkWater'), null, 'the tap works on day 1');
  atDay(sim, 2, 23); minutes(sim, 2);
  assert.equal(sim.util.waterOut, true, 'after its day the water is off');
  assert.ok(said.includes(T.waterOff), 'the log says so');
  stand(tap); assert.equal(waterBlocked(sim, tap, 'drinkWater'), 'tapDry');
  assert.equal(waterBlocked(sim, tap, 'splash'), 'tapDry');
  stand(tank); assert.equal(waterBlocked(sim, tank, 'drinkWater'), null, 'the tank does not use the mains');
});

test('the power stops on its day: lights go out, fridges stop slowing spoilage from that moment only', () => {
  const sim = fresh({ power: 2, seed: 'util-power' });
  const T = sim.data.files.text.utilities, said = messages(sim);
  const house = sim.world.buildings.find((b) => b.wired);
  const fridge = [...sim.containers.values()].find((c) => c.kind === 'fridge' && c.wired);
  assert.ok(house && fridge, 'a wired house with a fridge');
  const milk = makeItem(sim, 'long_life_milk'); milk.open = true; milk.openAge = 0;
  fridge.rolled = true; fridge.searched = true; fridge.items = [makeItem(sim, 'cheese')];
  const cheese = fridge.items[0];
  assert.equal(fridge.cold, true); assert.equal(house.power, true);
  // Half a day with the power on: the cheese ages a fifth as fast.
  atDay(sim, 1, 8); const a0 = cheese.age; minutes(sim, 600);
  const withPower = cheese.age - a0;
  assert.ok(Math.abs(withPower - 10 / sim.data.files.illness.fridgeSlow) < 0.05, 'ten hours at a fifth: ' + withPower);
  // The power fails on day 2.
  atDay(sim, 2, 21); minutes(sim, 3);
  assert.equal(sim.util.powerOut, true);
  assert.equal(house.power, false, 'the building is dark'); assert.equal(fridge.cold, false, 'the fridge is warm');
  assert.ok(said.includes(T.powerOff));
  const a1 = cheese.age; minutes(sim, 600);
  assert.ok(Math.abs(cheese.age - a1 - 10) < 0.05, 'ten hours at full speed after: ' + (cheese.age - a1));
  // A building with no mains (the shed) never was lit.
  assert.ok(sim.world.buildings.filter((b) => !b.wired).every((b) => !b.power));
  void milk; void freshness;
});

test('loot first found in a fridge after the power failed has aged a fifth as fast only until then', () => {
  const failed = fresh({ power: 3, seed: 'b' }), kept = fresh({ power: 40, seed: 'b' });
  atDay(failed, 6, 12); minutes(failed, 2); atDay(kept, 6, 12); minutes(kept, 2);
  const f1 = [...failed.containers.values()].find((c) => c.kind === 'fridge' && c.wired), f2 = kept.containers.get(f1.id);
  assert.equal(f1.cold, false); assert.equal(f2.cold, true);
  const slow = data.files.illness.fridgeSlow;
  const hours = (failed.clock.minutes - failed.stats.startMinutes) / 60, up = (failed.util.powerAt - failed.stats.startMinutes) / 60;
  assert.ok(up > 40 && up < hours, 'the power went on day 3');
  const a = rollLoot(failed, f1).filter((i) => i.age !== undefined), b = rollLoot(kept, f2).filter((i) => i.age !== undefined);
  assert.ok(a.length > 0 && a.length === b.length, 'there is something perishable in it');
  for (let i = 0; i < a.length; i++) assert.ok(Math.abs((a[i].age - b[i].age) - ((up / slow + (hours - up)) - hours / slow)) < 1e-6, 'it kept cold until the power failed and not after');
});

test('the radio warns on the day before, and only if it is on', () => {
  const sim = fresh({ water: 4, power: 5, seed: 'util-radio' });
  const T = sim.data.files.text.utilities, said = messages(sim);
  const radio = makeItem(sim, 'radio'); sim.player.inv.push(radio);
  // On day 2 nothing is said (the water goes on day 4, so the warning is on day 3). The radio is off.
  atDay(sim, 3, 6.9); minutes(sim, 90);
  assert.equal(said.filter((t) => t.startsWith(T.radioPrefix)).length, 0, 'a radio that is off says nothing');
  assert.ok(toggleRadio(sim, radio.uid).ok); assert.equal(radio.on, true);
  atDay(sim, 3, 11.9); minutes(sim, 20);
  const spoken = said.filter((t) => t.startsWith(T.radioPrefix));
  assert.equal(spoken.length, 1, 'one broadcast at midday');
  assert.ok(T.radioWater.some((w) => spoken[0].includes(w)), 'it is about the water');
  assert.ok(!T.radioPower.some((w) => spoken[0].includes(w)), 'the power goes a day later');
  // The next day it warns about the power instead.
  atDay(sim, 4, 6.9); minutes(sim, 90);
  assert.ok(T.radioPower.some((w) => said[said.length - 1].includes(w)) || said.some((t) => T.radioPower.some((w) => t.includes(w))), 'then the power');
  assert.ok(toggleRadio(sim, radio.uid).ok); assert.equal(radio.on, undefined);
});

test('tanks hold 40 to 80 L from the seed, and a drink takes 0.3 L', () => {
  const seen = new Set();
  for (let n = 0; n < 100; n++) { const l = tankLitres(seedToU32('t'), U.tank, n); assert.ok(l >= 40 && l <= 80); seen.add(l); }
  assert.ok(seen.size > 15);
  const sim = fresh({ seed: 'util-tank' });
  const tank = [...sim.water.values()].find((s) => s.kind === 'tank');
  assert.ok(tank.litres >= 40 && tank.litres <= 80, 'the tank starts with ' + tank.litres);
  const p = sim.player; p.x = p.prevX = (tank.box[0] + tank.box[2]) / 2; p.y = p.prevY = tank.box[3] + 0.3;
  const l0 = tank.litres;
  assert.ok(useWater(sim, tank.id, 'drinkWater').ok);
  assert.ok(Math.abs(l0 - tank.litres - 0.3) < 1e-9, 'a drink is 0.3 L');
  sim.player.inv.push(makeItem(sim, 'empty_bottle'));
  assert.ok(useWater(sim, tank.id, 'fillBottle').ok);
  assert.ok(Math.abs(l0 - tank.litres - 1.2) < 1e-9, 'a bottle is 0.9 L');
  tank.litres = 0.2;
  assert.equal(waterBlocked(sim, tank, 'drinkWater'), 'sourceEmpty', 'a dry tank gives nothing');
});

test('storms: the first on its seeded day 5 to 10, then about one day in six; noise is dulled to 70% and collectors fill', () => {
  const seed = seedToU32('storms'), first = rollDay(seed, 105, U.storm.firstDay);
  for (let d = 1; d < first; d++) assert.equal(stormOnDay(seed, U.storm, first, d), null, 'no storm before the first');
  const s = stormOnDay(seed, U.storm, first, first);
  assert.ok(s && s.end > s.start && (s.end - s.start) / 60 >= 1.5 && (s.end - s.start) / 60 <= 3.01, 'a short storm');
  let days = 0;
  for (let d = first + 1; d < first + 3000; d++) if (stormOnDay(seed, U.storm, first, d)) days++;
  assert.ok(days / 3000 > 0.14 && days / 3000 < 0.19, 'about one day in six: ' + days / 3000);
  const sim = fresh({ seed: 'storms' });
  sim.util.stormFirst = 3;
  atDay(sim, 3, 6); minutes(sim, 2);
  const st = stormToday(sim); assert.ok(st);
  sim.clock.minutes = st.start - 5; minutes(sim, 1);
  assert.equal(raining(sim), false); assert.equal(noiseFactor(sim), 1);
  sim.clock.minutes = st.start + 5; minutes(sim, 1);
  assert.equal(raining(sim), true); assert.equal(noiseFactor(sim), 0.7);
  // A noise of 10 m is heard as one of 7 m.
  sim.noises.length = 0; emitNoise(sim, 70, 80, 10, 'test'); assert.equal(sim.noises[0].radius, 7);
  // Rain fills a rain collector at the storm's rate, up to what it holds.
  sim.water.set('f:test', { id: 'f:test', kind: 'collector', name: 'Rain collector', box: [0, 0, 1, 1], drink: true, safe: true, litres: 0, capacity: 20 });
  const t0 = sim.clock.minutes; minutes(sim, 30);
  const got = sim.water.get('f:test').litres;
  assert.ok(Math.abs(got - (st.power / 60) * 30) < 0.2, 'half an hour of rain gave ' + got + ' L at ' + st.power.toFixed(1) + ' L an hour');
  minutes(sim, (st.end - sim.clock.minutes) - 1);
  assert.ok(sim.water.get('f:test').litres <= 20);
  assert.ok(t0 > 0);
});

test('a save in the middle of it all carries the failure days, the tank levels and the storm, and a 0.5.0 save rolls days after its today', async () => {
  const sim = fresh({ seed: 'util-save', water: 3, power: 9 });
  const tank = [...sim.water.values()].find((s) => s.kind === 'tank'); tank.litres = 51.3;
  atDay(sim, 3, 22); minutes(sim, 3);
  const st = JSON.parse(JSON.stringify(snapshotSim(sim)));
  const b = fresh({ seed: 'util-save' });
  restoreSim(b, st);
  assert.equal(b.util.waterOut, true); assert.equal(b.util.powerDay, 9); assert.equal(b.util.waterDay, 3);
  assert.equal([...b.water.values()].find((s) => s.kind === 'tank').litres, 51.3);
  // A save from before the utilities (no util record) rolls them again from its seed, after its own day.
  const old = JSON.parse(JSON.stringify(snapshotSim(sim))); delete old.util;
  const c = fresh({ seed: 'util-save' });
  restoreSim(c, old);
  const today = dayNumber(c.clock);
  assert.ok(c.util.waterDay > today && c.util.powerDay > today, 'failures are after day ' + today + ': ' + c.util.waterDay + ', ' + c.util.powerDay);
  assert.equal(c.util.waterOut, false); assert.equal(c.util.powerOut, false);
  refreshPower(c);
  assert.ok(waterSource(c, tank.id));
});
