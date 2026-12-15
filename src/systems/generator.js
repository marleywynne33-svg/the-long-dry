/**
 * The generator (Milestone 6, data/utilities.json generator). A 15 kg item you set down, a 10 L tank you fill from fuel cans, a lead
 * of up to 12 m to a building, and a switch. Running, it burns 1 L an hour (3% less for each Electrical level), is heard 30 m away,
 * and powers the lights and fridges of the building it is connected to. Run it indoors and the fumes build up: a headache after
 * 10 minutes, and 60 minutes is the end of you. It lives on its furniture as `gen`: {fuel (litres), on, link (building index or -1)}.
 */
import { roomAtPoint } from '../world/world.js';
import { skillBonus, addXp } from './skills.js';
import { emitNoise } from './noise.js';
import { centreOf } from './fire.js';
import { loseCondition } from './condition.js';
import { wake } from './sleep.js';

/**
 * Every generator that has been set down.
 * @param {any} sim
 * @returns {{rec:any, f:any}[]}
 */
export function generators(sim) {
  const out = [];
  for (const rec of sim.built) {
    if (rec.kind !== 'generator' || rec.gone) continue;
    const f = sim.world.furniture[rec.ref];
    if (f && f.gen) out.push({ rec, f });
  }
  return out;
}

/**
 * The buildings that running generators are feeding.
 * @param {any} sim
 * @returns {Set<number>}
 */
export function generatorFeeds(sim) {
  const set = new Set();
  for (const { f } of generators(sim)) if (f.gen.on && f.gen.fuel > 0 && f.gen.link >= 0) set.add(f.gen.link);
  return set;
}

/**
 * Buildings with a wall within the lead's reach of a generator, nearest first.
 * @param {any} sim
 * @param {any} f the generator's furniture
 * @returns {{index:number, name:string, d:number}[]}
 */
export function buildingsInRange(sim, f) {
  const c = centreOf(f), R = sim.data.files.utilities.generator.connectRange, out = [];
  for (const b of sim.world.buildings) {
    if (!b.wired) continue;
    const dx = Math.max(b.x - c.x, 0, c.x - (b.x + b.w)), dy = Math.max(b.y - c.y, 0, c.y - (b.y + b.h));
    const d = Math.hypot(dx, dy);
    if (d <= R) out.push({ index: b.index, name: b.name, d });
  }
  return out.sort((a, b) => a.d - b.d);
}

/**
 * The building a generator stands inside, or -1 when it is in the open.
 * @param {any} sim
 * @param {any} f
 * @returns {number}
 */
export function indoorsOf(sim, f) {
  const c = centreOf(f), ri = roomAtPoint(sim.world, c.x, c.y);
  return ri >= 0 && !sim.world.rooms[ri].outdoor ? sim.world.rooms[ri].building : -1;
}

/**
 * The fullest fuel can you carry, or null.
 * @param {any} sim
 * @returns {any|null}
 */
export function fuelCan(sim) {
  let best = null;
  for (const it of sim.player.inv) if (it.id === 'fuel_can' && it.uses > 0 && (!best || it.uses > best.uses)) best = it;
  return best;
}

/**
 * Is the generator within reach?
 * @param {any} sim
 * @param {any} f
 * @returns {boolean}
 */
export function genInReach(sim, f) {
  const c = centreOf(f), p = sim.player;
  return Math.hypot(c.x - p.x, c.y - p.y) <= sim.data.files.utilities.generator.reach + 0.4;
}

/**
 * Why a generator job cannot be done now, or null.
 * @param {any} sim
 * @param {any} f
 * @param {'genStart'|'genStop'|'genFuel'|'genConnect'|'genDisconnect'|'genPickUp'} kind
 * @param {number} [building] for a connection
 * @returns {string|null}
 */
export function genBlocked(sim, f, kind, building) {
  if (!f || !f.gen || f.removed) return 'gone';
  if (!genInReach(sim, f)) return 'outOfReach';
  const g = f.gen, G = sim.data.files.utilities.generator;
  switch (kind) {
    case 'genStart': return g.on ? 'genRunning' : g.fuel <= 0 ? 'genEmpty' : null;
    case 'genStop': return g.on ? null : 'genNotRunning';
    case 'genFuel': return g.fuel >= G.tank - 1e-6 ? 'genFull' : fuelCan(sim) ? null : 'genNoCan';
    case 'genConnect': return buildingsInRange(sim, f).some((b) => b.index === building) ? null : 'genNoBuilding';
    case 'genDisconnect': return g.link >= 0 ? null : 'genNotLinked';
    case 'genPickUp': return g.on ? 'genRunning' : null;
    default: return 'gone';
  }
}

/**
 * Do a generator job now its bar has filled.
 * @param {any} sim
 * @param {number} fid furniture id
 * @param {string} kind
 * @param {number} [building]
 * @returns {{ok:boolean, why?:string}}
 */
export function useGenerator(sim, fid, kind, building) {
  const f = sim.world.furniture[fid], why = genBlocked(sim, f, kind, building);
  if (why) return { ok: false, why };
  const g = f.gen, G = sim.data.files.utilities.generator, xp = sim.data.files.skills.xp.generator;
  if (kind === 'genStart') g.on = true;
  else if (kind === 'genStop') g.on = false;
  else if (kind === 'genFuel') {
    const can = fuelCan(sim), pour = Math.min(can.uses, G.tank - g.fuel);
    can.uses -= pour; g.fuel += pour;
    addXp(sim, 'electrical', xp);
  } else if (kind === 'genConnect') { g.link = building; addXp(sim, 'electrical', xp); } else if (kind === 'genDisconnect') g.link = -1;
  sim.bus.emit('generatorChanged', { id: fid, kind });
  return { ok: true };
}

/**
 * A game minute of generator: fuel burns, the noise goes out, the fumes build or clear.
 * @param {any} sim
 * @returns {void}
 */
export function tickGenerators(sim) {
  const G = sim.data.files.utilities.generator, T = sim.data.files.text.utilities, u = sim.util;
  const use = (G.litresPerHour * (1 - skillBonus(sim, 'electrical', 'fuel'))) / 60;
  let fumed = false;
  const here = (() => { const ri = roomAtPoint(sim.world, sim.player.x, sim.player.y); return ri >= 0 && !sim.world.rooms[ri].outdoor ? sim.world.rooms[ri].building : -1; })();
  for (const { f } of generators(sim)) {
    const g = f.gen;
    if (!g.on) continue;
    g.fuel = Math.max(0, g.fuel - use);
    if (g.fuel <= 0) {
      g.on = false;
      sim.bus.emit('message', { text: T.genOut, tone: 'warn' });
      sim.bus.emit('generatorChanged', { id: f.id, kind: 'out' });
      continue;
    }
    const c = centreOf(f);
    emitNoise(sim, c.x, c.y, G.noise, 'generator');
    const inside = indoorsOf(sim, f);
    if (inside >= 0 && inside === here) fumed = true;
  }
  if (fumed) {
    const before = u.fumes;
    u.fumes += 1;
    if (before < G.fumeWarnMinutes && u.fumes >= G.fumeWarnMinutes) {
      // Asleep, the waking line says it; awake, the warning does.
      if (!wake(sim, 'need', 'fumes')) sim.bus.emit('message', { text: T.fumesWarn, tone: 'warn' });
      sim.bus.emit('fumesWarned', {});
    }
    // Once the air is bad enough to warn, nobody sleeps in it: waking again at every minute, so a second lie-down is never a way to die in your sleep.
    if (u.fumes >= G.fumeWarnMinutes && sim.player.sleep) wake(sim, 'need', 'fumes');
    if (u.fumes >= G.fumeKillMinutes) loseCondition(sim, 1000, 'fumes');
  } else if (u.fumes > 0) u.fumes = Math.max(0, u.fumes - G.fumeRecover);
}
