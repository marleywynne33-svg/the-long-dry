/**
 * Campfires (Milestone 6, data/utilities.json campfire). A built campfire is lit and burns 3 game hours on its 2 planks; each plank
 * you add buys 90 minutes more (up to 6 hours). When it burns down it can be lit again with a lighter or matches if there is
 * any wood left, which is never so once it has gone out by itself. A bottle of creek water boiled beside a lit fire is safe.
 * The fire is the `fire` record on its furniture: {fuel (minutes), lit}.
 */
import { takeMaterial, countMaterial } from './materials.js';

/**
 * Every campfire in the world, lit or not.
 * @param {any} sim
 * @returns {{rec:any, f:any}[]}
 */
export function campfires(sim) {
  const out = [];
  for (const rec of sim.built) {
    if (rec.kind !== 'campfire' || rec.gone) continue;
    const f = sim.world.furniture[rec.ref];
    if (f && f.fire) out.push({ rec, f });
  }
  return out;
}

/** The centre of a piece of furniture. */
export function centreOf(f) { return { x: (f.collide[0] + f.collide[2]) / 2, y: (f.collide[1] + f.collide[3]) / 2 }; }

/**
 * Is the fire within the player's reach?
 * @param {any} sim
 * @param {any} f
 * @returns {boolean}
 */
export function fireInReach(sim, f) {
  const c = centreOf(f), p = sim.player;
  return Math.hypot(c.x - p.x, c.y - p.y) <= sim.data.files.utilities.campfire.reach;
}

/**
 * The lit campfire closest to the player within reach, or null.
 * @param {any} sim
 * @returns {any|null}
 */
export function litFireNear(sim) {
  let best = null, bd = Infinity;
  for (const { f } of campfires(sim)) {
    if (!f.fire.lit || !fireInReach(sim, f)) continue;
    const c = centreOf(f), d = Math.hypot(c.x - sim.player.x, c.y - sim.player.y);
    if (d < bd) { bd = d; best = f; }
  }
  return best;
}

/**
 * Why a campfire job cannot be done now, or null.
 * @param {any} sim
 * @param {any} f the fire's furniture
 * @param {'feedFire'|'lightFire'|'boil'} kind
 * @returns {string|null}
 */
export function fireBlocked(sim, f, kind) {
  if (!f || !f.fire || f.removed) return 'gone';
  const C = sim.data.files.utilities.campfire;
  if (!fireInReach(sim, f)) return 'outOfReach';
  if (kind === 'feedFire') {
    if (f.fire.fuel >= C.maxMinutes) return 'fireFull';
    return countMaterial(sim, 'plank') > 0 ? null : 'noPlank';
  }
  if (kind === 'lightFire') {
    if (f.fire.lit) return 'fireBurning';
    if (f.fire.fuel <= 0) return 'fireNoWood';
    return countMaterial(sim, 'lighter') > 0 || countMaterial(sim, 'matches') > 0 ? null : 'noLight';
  }
  if (!f.fire.lit) return 'fireNotLit';
  return sim.player.inv.some((i) => i.id === 'water_bottle' && i.unsafe) ? null : 'noUnsafe';
}

/**
 * Do a campfire job now its bar has filled.
 * @param {any} sim
 * @param {number} fid furniture id
 * @param {'feedFire'|'lightFire'|'boil'} kind
 * @returns {{ok:boolean, why?:string}}
 */
export function useFire(sim, fid, kind) {
  const f = sim.world.furniture[fid], why = fireBlocked(sim, f, kind);
  if (why) return { ok: false, why };
  const C = sim.data.files.utilities.campfire;
  if (kind === 'feedFire') {
    takeMaterial(sim, 'plank', 1);
    f.fire.fuel = Math.min(C.maxMinutes, f.fire.fuel + C.minutesPerPlank);
    sim.bus.emit('fireFed', { id: fid });
  } else if (kind === 'lightFire') {
    if (!takeMaterial(sim, 'lighter', 1)) takeMaterial(sim, 'matches', 1);
    f.fire.lit = true;
    sim.bus.emit('fireLit', { id: fid });
  } else {
    const b = sim.player.inv.find((i) => i.id === 'water_bottle' && i.unsafe);
    delete b.unsafe;
    sim.bus.emit('waterBoiled', { id: fid });
  }
  return { ok: true };
}

/**
 * A game minute passes at every campfire: wood burns, and it goes out when there is none.
 * @param {any} sim
 * @returns {void}
 */
export function tickFires(sim) {
  const T = sim.data.files.text.utilities;
  for (const { f } of campfires(sim)) {
    if (!f.fire.lit) continue;
    f.fire.fuel = Math.max(0, f.fire.fuel - 1);
    if (f.fire.fuel > 0) continue;
    f.fire.lit = false;
    const c = centreOf(f);
    if (Math.hypot(c.x - sim.player.x, c.y - sim.player.y) < 25) sim.bus.emit('message', { text: T.fireOut, tone: 'info' });
    sim.bus.emit('fireOut', { id: f.id });
  }
}
