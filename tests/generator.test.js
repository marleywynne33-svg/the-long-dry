// Milestone 6, Phase F: campfires, boiling, the generator and the servo pump.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { createSim, stepSim, emptyInput } from '../src/systems/sim.js';
import { addZombie } from '../src/systems/spawn.js';
import { makeItem } from '../src/entities/items.js';
import { build, builtRecord, takeDown, canPlace } from '../src/systems/building.js';
import { queueAction } from '../src/systems/actions.js';
import { applyCommands } from '../src/systems/commands.js';
import { fireBlocked, campfires } from '../src/systems/fire.js';
import { genBlocked, buildingsInRange, generators, fuelCan } from '../src/systems/generator.js';
import { pumpBlocked, reserveOf, pumpSeconds } from '../src/systems/fuelpump.js';
import { setSkillLevel, skillsOf } from '../src/systems/skills.js';
import { snapshotSim, restoreSim } from '../src/save/snapshot.js';
import { useWater } from '../src/systems/water.js';
import { sleepBlocked } from '../src/systems/sleep.js';
import { stormToday } from '../src/systems/weather.js';
import { itemChoices, furnitureChoices } from '../src/systems/choices.js';

const data = await loadData();
const fresh = (o = {}) => createSim(data, { seed: 'gen', zombies: 0, scenario: 'yard', ...o });
const steps = (sim, n) => { for (let i = 0; i < n; i++) stepSim(sim, emptyInput(), 1 / 30); };
const minutes = (sim, n) => steps(sim, Math.round(n * 30));
const add = (sim, id, o = {}) => { const it = makeItem(sim, id, o); sim.player.inv.push(it); return it; };
const stock = (sim) => { add(sim, 'hammer'); for (let i = 0; i < 12; i++) add(sim, 'plank'); add(sim, 'lighter'); };
const SPOT = { x: 63, y: 68, face: 'S' };
function place(sim, id, spot = SPOT) {
  sim.player.x = sim.player.prevX = spot.x + 0.5; sim.player.y = sim.player.prevY = spot.y - 1.4;
  const r = build(sim, id, spot);
  assert.ok(r.ok, 'built ' + id + ': ' + r.why);
  const rec = sim.built[sim.built.length - 1];
  return sim.world.furniture[rec.ref];
}
const run = (sim, kind, extra = {}) => { queueAction(sim, { kind, ...extra }); const secs = sim.player.queue[0] ? 0 : 0; void secs; };
const doJob = (sim, kind, extra) => {
  const before = sim.player.queue.length;
  queueAction(sim, { kind, ...extra });
  assert.equal(sim.player.queue.length, before + 1, kind + ' was queued');
  let n = 0; while (sim.player.queue.length && n++ < 3000) stepSim(sim, emptyInput(), 1 / 30);
  return n / 30;
};

test('a campfire is lit when built, burns 3 hours on its 2 planks, takes 90 minutes a plank up to 6 hours, and goes out', () => {
  const sim = fresh(), said = []; sim.bus.on('message', (e) => said.push(e.text));
  stock(sim);
  const f = place(sim, 'campfire');
  assert.deepEqual(f.fire, { fuel: 180, lit: true });
  minutes(sim, 60); assert.ok(Math.abs(f.fire.fuel - 120) <= 1, 'an hour used: ' + f.fire.fuel);
  assert.equal(fireBlocked(sim, f, 'feedFire'), null);
  assert.ok(doJob(sim, 'feedFire', { fid: f.id }) >= 1.9, 'two seconds');
  assert.ok(Math.abs(f.fire.fuel - 210) <= 1, 'a plank buys 90 minutes: ' + f.fire.fuel);
  for (let i = 0; i < 4; i++) doJob(sim, 'feedFire', { fid: f.id });
  assert.ok(f.fire.fuel <= 360 + 1e-9, 'no more than 6 hours');
  f.fire.fuel = 2; minutes(sim, 3);
  assert.equal(f.fire.lit, false); assert.ok(said.includes(sim.data.files.text.utilities.fireOut));
  assert.equal(fireBlocked(sim, f, 'lightFire'), 'fireNoWood', 'burnt right down: no wood to light');
  doJob(sim, 'feedFire', { fid: f.id });
  assert.equal(fireBlocked(sim, f, 'lightFire'), null);
  const lighter = sim.player.inv.find((i) => i.id === 'lighter'), u0 = lighter.uses;
  doJob(sim, 'lightFire', { fid: f.id });
  assert.equal(f.fire.lit, true); assert.equal(lighter.uses, u0 - 1, 'a lighter has a use less');
});

test('boiling: 10 s makes a bottle of creek water safe, only beside a lit fire', () => {
  const sim = fresh();
  stock(sim);
  const f = place(sim, 'campfire');
  const creek = [...sim.water.values()].find((s) => s.kind === 'creek');
  const p = sim.player, bottle = add(sim, 'empty_bottle');
  // Fill it at the creek: it is not safe to drink.
  p.x = p.prevX = creek.box[0] + 0.5; p.y = p.prevY = creek.box[1] + 0.5;
  assert.ok(useWater(sim, creek.id, 'fillBottle').ok);
  const full = p.inv.find((i) => i.id === 'water_bottle');
  assert.equal(full.unsafe, true);
  // Away from the fire it cannot be boiled.
  assert.equal(fireBlocked(sim, f, 'boil'), 'outOfReach');
  p.x = p.prevX = f.collide[0] + 0.5; p.y = p.prevY = f.collide[1] - 1.2;
  assert.equal(fireBlocked(sim, f, 'boil'), null);
  f.fire.lit = false; assert.equal(fireBlocked(sim, f, 'boil'), 'fireNotLit'); f.fire.lit = true;
  const secs = doJob(sim, 'boil', { fid: f.id });
  assert.ok(secs >= 9.9 && secs < 11, 'ten seconds: ' + secs);
  assert.equal(full.unsafe, undefined, 'it is safe now');
  assert.equal(fireBlocked(sim, f, 'boil'), 'noUnsafe', 'and there is nothing more to boil');
  void bottle;
});

test('the generator: set down with its fuel, fill from cans, connect within 12 m, run for the building, burn 1 L an hour, stop when dry', () => {
  const sim = fresh({ power: 0 }), said = []; sim.bus.on('message', (e) => said.push(e.text));
  const house = sim.world.buildings.find((b) => b.wired);
  const fridge = [...sim.containers.values()].find((c) => c.kind === 'fridge' && c.wired);
  steps(sim, 40);
  assert.equal(sim.util.powerOut, true, 'power 0 is out from the start'); assert.equal(house.power, false); assert.equal(fridge.cold, false);
  // The item, with an empty tank.
  const g = add(sim, 'generator', { uses: 0 });
  assert.equal(g.uses, 0); assert.ok(data.files.items.items.find((i) => i.id === 'generator').weight === 15);
  const f = place(sim, 'generator');
  assert.equal(sim.player.inv.some((i) => i.id === 'generator'), false, 'the item is now a generator in the world');
  assert.deepEqual(f.gen, { fuel: 0, on: false, link: -1 });
  // Nothing to run on.
  assert.equal(genBlocked(sim, f, 'genStart'), 'genEmpty');
  const cans = [add(sim, 'fuel_can'), add(sim, 'fuel_can')];
  assert.equal(cans[0].uses, 5, 'a full can is 5 L');
  assert.equal(fuelCan(sim).uses, 5);
  const xp0 = skillsOf(sim).xp.electrical || 0;
  assert.equal(doJob(sim, 'genFuel', { fid: f.id }) >= 4.9, true);
  assert.equal(f.gen.fuel, 5); assert.equal(cans.filter((c) => c.uses === 0).length, 1, 'one can is empty');
  assert.equal(skillsOf(sim).xp.electrical, xp0 + 20, '20 Electrical for fuelling');
  doJob(sim, 'genFuel', { fid: f.id });
  assert.equal(f.gen.fuel, 10, 'the tank holds 10 L');
  assert.equal(genBlocked(sim, f, 'genFuel'), 'genFull');
  // Connect: the house is within 12 m, and only a building with wiring is offered.
  const near = buildingsInRange(sim, f);
  assert.deepEqual(near.map((b) => b.index), [house.index], 'only the farmhouse, within 12 m');
  assert.equal(genBlocked(sim, f, 'genConnect', 1), 'genNoBuilding', 'the shed has no mains and is out of range');
  doJob(sim, 'genConnect', { fid: f.id, b: house.index });
  assert.equal(f.gen.link, house.index);
  assert.equal(house.power, false, 'connected but switched off: still dark');
  doJob(sim, 'genStart', { fid: f.id });
  assert.equal(f.gen.on, true); assert.equal(house.power, true, 'the lights are on'); assert.equal(fridge.cold, true, 'and the fridge is cold');
  // Over three hours it uses 3 L.
  minutes(sim, 180);
  assert.ok(Math.abs(f.gen.fuel - 7) < 0.05, 'three hours used 3 L: ' + f.gen.fuel);
  // Electrical makes it a little thriftier: 3% a level.
  setSkillLevel(sim, 'electrical', 5);
  const before = f.gen.fuel; minutes(sim, 60);
  assert.ok(Math.abs((before - f.gen.fuel) - 0.85) < 0.01, 'level 5: 15% less an hour: ' + (before - f.gen.fuel));
  // Run it dry: it stops, with a word, and the house goes dark again.
  f.gen.fuel = 0.01; minutes(sim, 2);
  assert.equal(f.gen.on, false); assert.equal(house.power, false); assert.equal(fridge.cold, false);
  assert.ok(said.includes(sim.data.files.text.utilities.genOut));
  // Pick it up: it comes back as an item with what was in the tank (rounded to 0.1 L).
  f.gen.fuel = 3.14;
  const rec = builtRecord(sim, 'furniture', f.id);
  assert.ok(takeDown(sim, rec).ok);
  const dropped = [...sim.floor.values()].flatMap((c) => c.items).find((i) => i.id === 'generator');
  assert.ok(dropped && dropped.uses === 3.14, 'it keeps its fuel to the last drop: ' + (dropped && dropped.uses));
  assert.equal(generators(sim).length, 0);
});

test('a running generator is heard 30 m away, every minute', () => {
  const sim = fresh();
  const f = (add(sim, 'generator', { uses: 5 }), place(sim, 'generator'));
  f.gen.fuel = 5; f.gen.on = true;
  sim.player.x = sim.player.prevX = 40; sim.player.y = sim.player.prevY = 80;
  const heard = []; sim.bus.on('noise', (e) => { if (e.kind === 'generator') heard.push(e.radius); });
  minutes(sim, 5);
  assert.ok(heard.length >= 4 && heard.every((r) => r === 30), 'a 30 m noise each minute: ' + heard.join());
});

test('a generator running indoors: a headache after 10 minutes, dead after 60; outdoors, nothing', () => {
  const sim = fresh(), said = []; sim.bus.on('message', (e) => said.push(e.text));
  const house = sim.world.buildings.find((b) => b.wired);
  // Put one inside the farmhouse's first room.
  const room = sim.world.rooms.find((r) => r.building === house.index && !r.outdoor);
  const [rx, ry] = room.rects[0];
  const f = (add(sim, 'generator', { uses: 10 }), place(sim, 'generator', { x: rx + 1, y: ry + 1, face: 'S' }));
  f.gen.fuel = 10; f.gen.on = true; f.gen.link = house.index;
  const p = sim.player; p.x = p.prevX = rx + 2.5; p.y = p.prevY = ry + 2.5;
  minutes(sim, 9); assert.equal(said.includes(sim.data.files.text.utilities.fumesWarn), false, 'nothing yet at 9 minutes');
  minutes(sim, 2); assert.equal(said.includes(sim.data.files.text.utilities.fumesWarn), true, 'the warning at 10');
  assert.equal(p.dead, false);
  minutes(sim, 52);
  assert.equal(p.dead, true, 'an hour is fatal'); assert.equal(sim.death.cause, 'fumes');
  // The same hour outdoors, in the open: no harm.
  const open = fresh();
  const g2 = (add(open, 'generator', { uses: 10 }), place(open, 'generator'));
  g2.gen.fuel = 10; g2.gen.on = true; g2.gen.link = 0;
  minutes(open, 90); assert.equal(open.player.dead, false); assert.equal(open.util.fumes, 0);
});

test('once the fumes have warned you cannot lie down in them, and if you somehow sleep on you are woken every minute: no one dies asleep from them', () => {
  const sim = fresh();
  const house = sim.world.buildings.find((b) => b.wired);
  const room = sim.world.rooms.find((r) => r.building === house.index && !r.outdoor);
  const [rx, ry] = room.rects[0];
  const f = (add(sim, 'generator', { uses: 10 }), place(sim, 'generator', { x: rx + 1, y: ry + 1, face: 'S' }));
  f.gen.fuel = 10; f.gen.on = true; f.gen.link = house.index;
  const p = sim.player; p.x = p.prevX = rx + 2.5; p.y = p.prevY = ry + 2.5; sim.god = false;
  minutes(sim, 11);
  assert.ok(sim.util.fumes >= 10);
  const bed = [...sim.beds.values()][0];
  p.needs.tiredness = 80;
  p.sleep = { where: 'floor', id: null, since: sim.time, from: 80, x: p.x, y: p.y };
  minutes(sim, 1.2);
  assert.equal(p.sleep, null, 'woken');
  assert.equal(sleepBlocked(sim, bed.id), 'fumes', 'and the bed refuses you');
  void bed;
});

test('a servo pump fills a fuel can in 6 s with power; with none it is a 14 s hand pump, heard 12 m away; the tank under it runs out', () => {
  const sim = createSim(data, { seed: 'pump', zombies: 0, mapId: 'carrow', scenario: 'new_town' });
  const servo = sim.world.buildings.find((b) => b.id === 'servo');
  const pump = sim.world.furniture.find((f) => f.type === 'fuel_pump');
  const p = sim.player; p.x = p.prevX = (pump.collide[0] + pump.collide[2]) / 2; p.y = p.prevY = pump.collide[3] + 0.9;
  const heard = []; sim.bus.on('noise', (e) => { if (e.kind === 'pump') heard.push(e.radius); });
  assert.equal(pumpBlocked(sim, pump), 'pumpNoCan');
  const can = add(sim, 'fuel_can', { uses: 1 });
  assert.equal(servo.power, true); assert.equal(pumpSeconds(sim, pump), 6);
  const t1 = doJob(sim, 'pump', { fid: pump.id });
  assert.ok(t1 >= 5.9 && t1 < 7, 'with power: ' + t1 + ' s'); assert.equal(can.uses, 5, 'filled to 5 L'); assert.deepEqual(heard, [6]);
  assert.equal(reserveOf(sim, servo.index), 200 - 4, 'the tank under the forecourt is drawn down');
  sim.util.powerOut = true; sim.util.powerAt = 0; import('../src/systems/utilities.js').then((m) => m.refreshPower(sim));
  return import('../src/systems/utilities.js').then((m) => {
    m.refreshPower(sim);
    assert.equal(servo.power, false); assert.equal(pumpSeconds(sim, pump), 14);
    can.uses = 0;
    const t2 = doJob(sim, 'pump', { fid: pump.id });
    assert.ok(t2 >= 13.9 && t2 < 15, 'by hand: ' + t2 + ' s'); assert.equal(can.uses, 5); assert.equal(heard[1], 12);
    sim.util.fuel[servo.index] = 2; can.uses = 0;
    doJob(sim, 'pump', { fid: pump.id });
    assert.equal(can.uses, 2, 'only what was left'); assert.equal(pumpBlocked(sim, pump), 'pumpDry', 'the tank is empty');
    can.uses = 5; assert.equal(pumpBlocked(sim, pump), 'pumpNoCan', 'and a full can has no room');
  });
});

test('the menus offer the right things: the radio, the generator in your pack, a fire, a set-down generator', () => {
  const sim = fresh();
  stock(sim);
  const labels = (r) => r.options.map((o) => o.label);
  const radio = add(sim, 'radio'), gen = add(sim, 'generator', { uses: 2 });
  assert.ok(labels(itemChoices(sim, 'inv', radio)).includes('Switch on'));
  radio.on = true; assert.ok(labels(itemChoices(sim, 'inv', radio)).includes('Switch off'));
  assert.ok(labels(itemChoices(sim, 'inv', gen)).some((l) => l.startsWith('Set it down')));
  const fire = place(sim, 'campfire');
  const fl = labels(furnitureChoices(sim, fire.id));
  assert.ok(fl.some((l) => l.startsWith('Boil')) && fl.some((l) => l.startsWith('Put a plank')), fl.join(' / '));
  assert.ok(!fl.some((l) => l.startsWith('Light')), 'a lit fire is not offered a light');
  const boil = furnitureChoices(sim, fire.id).options.find((o) => o.label.startsWith('Boil'));
  assert.equal(boil.ok, false, 'no creek water to boil yet');
  void canPlace; void applyCommands; void addZombie; void campfires; void snapshotSim; void restoreSim; void run;
});

test('a save in the middle of a storm, a running generator, a burning fire, tank levels and a radio carries on exactly: the next 1,000 steps match', () => {
  const sim = fresh({ seed: 'gen-save', power: 1, water: 1 });
  stock(sim);
  for (let i = 0; i < 2; i++) { for (let j = 0; j < 6; j++) add(sim, 'plank'); }
  add(sim, 'nails', { qty: 50 }); add(sim, 'rag', { qty: 4 }); add(sim, 'tarp');
  setSkillLevel(sim, 'carpentry', 3);
  const radio = add(sim, 'radio'); radio.on = true;
  const house = sim.world.buildings.find((b) => b.wired);
  const gen = (add(sim, 'generator', { uses: 6 }), place(sim, 'generator'));
  const fire = place(sim, 'campfire', { x: 66, y: 68, face: 'S' });
  const col = place(sim, 'collector', { x: 68, y: 66, face: 'S' });
  const can = add(sim, 'fuel_can', { uses: 3 });
  gen.gen.link = house.index; gen.gen.on = true;
  sim.water.get('f:' + col.id).litres = 4.5;
  [...sim.water.values()].find((s) => s.kind === 'tank').litres = 61.7;
  addZombie(sim, 70, 80, 0);
  // Put the clock where a storm starts about ten game minutes from now.
  sim.util.stormFirst = 2; sim.clock.minutes = 1440 + 5 * 60;
  const st = stormOn(sim); sim.clock.minutes = st.start - 10;
  sim.player.x = sim.player.prevX = 61; sim.player.y = sim.player.prevY = 69.2; sim.god = true;
  minutes(sim, 3);
  const snap = JSON.parse(JSON.stringify(snapshotSim(sim)));
  const twin = fresh({ seed: 'gen-save' }); restoreSim(twin, snap);
  const live = (s) => JSON.stringify({
    water: [...s.water.values()].map((w) => [w.id, w.litres]), power: s.world.buildings.map((b) => b.power),
    cold: [...s.containers.values()].filter((c) => c.wired).map((c) => c.cold),
    gens: generators(s).map(({ f }) => f.gen), fires: campfires(s).map(({ f }) => f.fire), util: s.util,
    radio: s.player.inv.filter((i) => i.id === 'radio').map((i) => !!i.on), cans: s.player.inv.filter((i) => i.id === 'fuel_can').map((i) => i.uses),
  });
  assert.equal(live(twin), live(sim), 'the loaded game starts out the same');
  steps(sim, 1000); steps(twin, 1000);
  assert.ok(sim.util.wasRaining, 'it rained during the thousand steps');
  assert.ok(sim.water.get('f:' + col.id).litres > 4.5, 'and filled the collector');
  assert.equal(live(twin), live(sim), 'the storm, generator, fire, tanks and radio match after 1,000 steps');
  assert.deepEqual(JSON.parse(JSON.stringify(snapshotSim(twin))), JSON.parse(JSON.stringify(snapshotSim(sim))), 'and so does everything else');
  void can;
});

function stormOn(sim) { return stormToday(sim); }
