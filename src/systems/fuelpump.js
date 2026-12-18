/**
 * The servo's fuel pumps (Milestone 6). With the building's power on, a pump fills a fuel can in a few seconds; with it off, the
 * same pump is worked by hand, which takes longer and is heard 12 m away. The tanks under the forecourt hold a fixed reserve
 * (data/utilities.json pump.reserve) that every fill draws down.
 */
import { roomAtPoint } from '../world/world.js';
import { centreOf } from './fire.js';
import { emitNoise } from './noise.js';

const CAN = 'fuel_can';

/**
 * The building a pump belongs to (the servo), or -1.
 * @param {any} sim
 * @param {any} f
 * @returns {number}
 */
export function pumpBuilding(sim, f) {
  const c = centreOf(f), ri = roomAtPoint(sim.world, c.x, c.y);
  return ri >= 0 ? sim.world.rooms[ri].building : -1;
}

/**
 * Litres left in the tanks under a servo.
 * @param {any} sim
 * @param {number} building
 * @returns {number}
 */
export function reserveOf(sim, building) {
  const u = sim.util;
  if (!u.fuel) u.fuel = {};
  if (u.fuel[building] === undefined) u.fuel[building] = sim.data.files.utilities.pump.reserve;
  return u.fuel[building];
}

/**
 * Is the pump electric just now (its building has power)?
 * @param {any} sim
 * @param {any} f
 * @returns {boolean}
 */
export function pumpPowered(sim, f) {
  const b = pumpBuilding(sim, f);
  return b >= 0 && !!sim.world.buildings[b].power;
}

/**
 * The carried can with the most room, or null.
 * @param {any} sim
 * @returns {any|null}
 */
export function emptiestCan(sim) {
  const room = sim.data.files.items.items.find((i) => i.id === CAN).uses;
  let best = null;
  for (const it of sim.player.inv) if (it.id === CAN && it.uses < room && (!best || it.uses < best.uses)) best = it;
  return best;
}

/**
 * Why a pump cannot be used now, or null.
 * @param {any} sim
 * @param {any} f
 * @returns {string|null}
 */
export function pumpBlocked(sim, f) {
  if (!f || f.removed || f.type !== 'fuel_pump') return 'gone';
  const c = centreOf(f), p = sim.player;
  if (Math.hypot(c.x - p.x, c.y - p.y) > sim.data.files.utilities.pump.reach) return 'outOfReach';
  if (!emptiestCan(sim)) return 'pumpNoCan';
  if (reserveOf(sim, pumpBuilding(sim, f)) <= 0) return 'pumpDry';
  return null;
}

/**
 * Seconds a fill takes (a hand pump is slower).
 * @param {any} sim
 * @param {any} f
 * @returns {number}
 */
export function pumpSeconds(sim, f) {
  const P = sim.data.files.utilities.pump;
  return pumpPowered(sim, f) ? P.seconds : P.handSeconds;
}

/**
 * Noise at the start of pumping: a hand pump is the louder.
 * @param {any} sim
 * @param {any} f
 * @returns {void}
 */
export function pumpNoise(sim, f) {
  const P = sim.data.files.utilities.pump, c = centreOf(f);
  emitNoise(sim, c.x, c.y, pumpPowered(sim, f) ? P.noise : P.handNoise, 'pump');
}

/**
 * Fill the can with most room, as far as it goes.
 * @param {any} sim
 * @param {number} fid
 * @returns {{ok:boolean, why?:string, litres?:number}}
 */
export function usePump(sim, fid) {
  const f = sim.world.furniture[fid], why = pumpBlocked(sim, f);
  if (why) return { ok: false, why };
  const can = emptiestCan(sim), b = pumpBuilding(sim, f), full = sim.data.files.items.items.find((i) => i.id === CAN).uses;
  const litres = Math.min(full - can.uses, reserveOf(sim, b));
  can.uses += litres;
  sim.util.fuel[b] -= litres;
  sim.bus.emit('fuelPumped', { id: fid, litres, hand: !pumpPowered(sim, f) });
  return { ok: true, litres };
}
