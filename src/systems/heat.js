/**
 * Heat (MILESTONE4.md): each game hour it changes by sun + clothing + exertion - cooling.
 * Sun: (air temperature - 30) x 0.8, never below 0, x 0.4 in shade or indoors. Clothing: the warmth
 * of what you wear, only when the air is over 30 (a hat cools you only in the sun). Exertion:
 * running, fighting, carrying more than your limit. Cooling: shade or indoors when not running or
 * fighting; at night in the open a little less. Splashing water at a tap, tank or trough cools you
 * at once, once per 30 minutes.
 */
import { airTemperature, daylight, hourOfDay } from '../core/time.js';
import { roomAtPoint } from '../world/world.js';
import { itemDef } from '../entities/items.js';

/**
 * Where the player stands: indoors (a room with walls), under a roof (the verandah) or a tree, or
 * out in the open.
 * @param {any} sim
 * @returns {{indoors:boolean, shade:boolean}}
 */
export function shelter(sim) {
  const p = sim.player, w = sim.world;
  const r = roomAtPoint(w, p.x, p.y, p.z);
  if (r >= 0 && !w.rooms[r].outdoor) return { indoors: true, shade: true };
  if (r >= 0) return { indoors: false, shade: true };
  if (!w.shadeTrees) w.shadeTrees = w.props.filter((q) => q.def.shade).map((q) => [q.x, q.y, q.def.shade]);
  for (const [x, y, rad] of w.shadeTrees) if (Math.hypot(x - p.x, y - p.y) <= rad) return { indoors: false, shade: true };
  return { indoors: false, shade: false };
}

/**
 * Is the player fighting (swinging, or hit or attacking in the last few seconds)?
 * @param {any} sim
 * @returns {boolean}
 */
export function fighting(sim) {
  const p = sim.player, H = sim.data.files.needs.heat;
  return !!p.action || sim.time - (p.lastFightAt ?? -1e9) < H.fightingSeconds;
}

/**
 * The parts of this hour's change in heat, for the rate and for the tooltip.
 * @param {any} sim
 * @returns {{sun:number, clothing:number, exertion:number, cooling:number, total:number, air:number, indoors:boolean, shade:boolean, night:boolean}}
 */
export function heatParts(sim) {
  const p = sim.player, H = sim.data.files.needs.heat, T = sim.data.files.time;
  const air = airTemperature(sim.clock, T, sim.seed);
  const { indoors, shade } = shelter(sim);
  const night = daylight(hourOfDay(sim.clock), T) < H.nightLight;
  let sun = Math.max(0, (air - H.sunFrom) * H.perDegree);
  if (shade) sun *= H.shadeFactor;
  let clothing = 0;
  if (air > H.clothingAbove) {
    for (const it of p.inv) {
      if (!it.slot) continue;
      const d = itemDef(sim.data, it.id);
      if (!d.warmth) continue;
      // A hat's shade only helps out in the sun.
      if (d.warmth < 0 && (shade || night)) continue;
      clothing += d.warmth;
    }
  }
  const running = p.moving && p.mode === 'run';
  const fight = fighting(sim);
  let exertion = 0;
  if (running) exertion += H.running;
  if (fight) exertion += H.fighting;
  if (p.load && p.load.ratio > 1 + 1e-9) exertion += H.overloaded;
  let cooling = 0;
  if ((indoors || shade) && !running && !fight) cooling = H.coolShade;
  else if (night && !indoors) cooling = H.coolNight;
  return { sun, clothing, exertion, cooling, total: sun + clothing + exertion - cooling, air, indoors, shade, night };
}

/**
 * Splash water on yourself at a tap, tank or trough: cooler at once, once per 30 minutes.
 * @param {any} sim
 * @returns {boolean} false if it is too soon
 */
export function splash(sim) {
  const p = sim.player, H = sim.data.files.needs.heat;
  if (sim.clock.minutes - (p.splashedAt ?? -1e9) < H.splashEveryMinutes) return false;
  p.splashedAt = sim.clock.minutes;
  p.needs.heat = Math.max(0, p.needs.heat + H.splash);
  sim.bus.emit('splashed', { x: p.x, y: p.y });
  return true;
}
