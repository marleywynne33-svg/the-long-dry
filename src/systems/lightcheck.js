/**
 * Is there light to read by? Daylight, a lit room (a room with lights in a building with its power on), or a lit torch.
 * One place for this, so reading and anything else that needs light ask the same question.
 */
import { daylight, hourOfDay } from '../core/time.js';
import { roomAtPoint } from '../world/world.js';
import { litTorch } from './torch.js';

/**
 * Is the room at a point lit (lights on, power on)?
 * @param {any} sim
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
export function roomLitAt(sim, x, y) {
  const w = sim.world, ri = roomAtPoint(w, x, y);
  if (ri < 0) return false;
  const r = w.rooms[ri];
  return !!r.lit && !!w.buildings[r.building].power;
}

/**
 * Enough light for the player to read.
 * @param {any} sim
 * @param {number} threshold daylight (0 to 1) above which the day is bright enough
 * @returns {boolean}
 */
export function lightToReadBy(sim, threshold) {
  const p = sim.player;
  if (daylight(hourOfDay(sim.clock), sim.data.files.time) > threshold) return true;
  return roomLitAt(sim, p.x, p.y) || !!litTorch(sim);
}
