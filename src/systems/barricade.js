/**
 * Barricades (Milestone 6, data/barricades.json). A window or door may carry pieces on one face: planks (up to 4 on a window,
 * 3 on a door, 80 hit points each), or one sheet of metal (250), and a window may also hang a tarp (no strength, blocks sight and
 * light). door.bar / window.bar = { face, pieces: [{k, hp, max, slot}], tarp, fallen }. Zombies break the pieces first, one
 * after another, then the glass or the door, so a full window (350 in all) stands 42 s against one zombie and 21 against two.
 */
import { skillBonus, addXp } from './skills.js';
import { countMaterial, takeMaterial, hasTool } from './materials.js';
import { chance } from '../core/random.js';
import { makeItem } from '../entities/items.js';
import { putOnFloor } from './containers.js';
import { emitNoise } from './noise.js';
import { edgeCentre, faceOf, isDoor, plankCount, hasMetal, isBarricaded, settle, absorbBlow } from '../world/bars.js';
export { edgeCentre, faceOf, isDoor, plankCount, hasMetal, isBarricaded, barHp, blocksSight, absorbBlow, clearOnBreak } from '../world/bars.js';

/**
 * Why this cannot be put up (a key into text.inventory.why), or null.
 * @param {any} sim
 * @param {'plank'|'metal'|'tarp'} what
 * @param {any} b door or window record
 * @returns {string|null}
 */
export function barricadeBlocked(sim, what, b) {
  const C = sim.data.files.barricades, p = sim.player, door = isDoor(b);
  if (b.broken) return 'barBroken';
  if (!reachable(sim, b)) return 'outOfReach';
  if (door && b.open) return 'barCloseFirst';
  if (what !== 'tarp' && !hasTool(sim, 'hammer')) return 'needHammer';
  const face = faceOf(b, p.x, p.y);
  if (b.bar && b.bar.face !== face && (b.bar.pieces.length || b.bar.tarp)) return 'barOtherSide';
  if (what === 'plank') {
    if (hasMetal(b)) return 'barMetalUp';
    if (plankCount(b) >= C.plank.max[door ? 'door' : 'window']) return 'barFull';
    if (countMaterial(sim, 'plank') < 1) return 'needPlank';
    if (countMaterial(sim, 'nails') < C.plank.nails) return 'needNails';
  } else if (what === 'metal') {
    if (plankCount(b) > 0) return 'barPlanksFirst';
    if (hasMetal(b)) return 'barFull';
    if (countMaterial(sim, 'sheet_metal') < 1) return 'needMetal';
    if (countMaterial(sim, 'nails') < C.metal.nails) return 'needNails';
  } else {
    if (door) return 'barNoTarpDoor';
    if (b.bar && b.bar.tarp) return 'barFull';
    if (countMaterial(sim, 'tarp') < 1) return 'needTarp';
    if (countMaterial(sim, 'duct_tape') < C.tarp.tape) return 'needTape';
  }
  return null;
}

/**
 * Is the player close enough to work on it (and on its own side of nothing else)?
 * @param {any} sim
 * @param {any} b
 * @returns {boolean}
 */
export function reachable(sim, b) {
  const c = edgeCentre(b), p = sim.player;
  return Math.hypot(c.x - p.x, c.y - p.y) <= sim.data.files.barricades.reach + 0.3;
}

/**
 * Seconds for a piece of work, with Carpentry (5% quicker a level).
 * @param {any} sim
 * @param {'plank'|'metal'|'tarp'|'remove'} what
 * @returns {number}
 */
export function barricadeSeconds(sim, what) {
  const C = sim.data.files.barricades;
  let secs = C[what].seconds * Math.max(0.2, 1 - skillBonus(sim, 'carpentry', 'speed'));
  // Taking something down without a hammer or a crowbar can still be done, with your hands, in three times the time: a lost hammer must never leave you walled in.
  if (what === 'remove' && !hasTool(sim, 'hammer') && !hasTool(sim, 'crowbar')) secs *= C.remove.bareHandsFactor;
  return secs;
}

/**
 * Noise radius for a piece of work: 25 m for planks and sheet metal, none for a tarp, 12 m taking one off.
 * @param {any} sim
 * @param {'plank'|'metal'|'tarp'|'remove'} what
 * @returns {number}
 */
export function barricadeNoise(sim, what) {
  return sim.data.files.barricades[what].noise;
}

/** The first of the slots that is not used, in the order that looks right on that kind of opening. */
function freeSlot(C, b) {
  const slots = C.slots[isDoor(b) ? 'door' : 'window'];
  const used = new Set(b.bar.pieces.map((p) => p.slot));
  for (let i = 0; i < slots.length; i++) if (!used.has(i)) return i;
  return 0;
}

/**
 * Put a piece up (the bar has filled): checks again, uses the materials, adds the piece on the player's side.
 * @param {any} sim
 * @param {'plank'|'metal'|'tarp'} what
 * @param {any} b
 * @returns {{ok:boolean, why?:string}}
 */
export function putUp(sim, what, b) {
  const why = barricadeBlocked(sim, what, b);
  if (why) return { ok: false, why };
  const C = sim.data.files.barricades, p = sim.player;
  if (!b.bar) b.bar = { face: faceOf(b, p.x, p.y), pieces: [], tarp: false, fallen: 0 };
  if (what === 'tarp') {
    takeMaterial(sim, 'tarp', 1); takeMaterial(sim, 'duct_tape', C.tarp.tape);
    b.bar.tarp = true;
  } else {
    takeMaterial(sim, what === 'plank' ? 'plank' : 'sheet_metal', 1); takeMaterial(sim, 'nails', C[what].nails);
    const hp = Math.round(C[what].hp * (1 + skillBonus(sim, 'carpentry', 'hp')));
    b.bar.pieces.push({ k: what, hp, max: hp, slot: freeSlot(C, b) });
    addXp(sim, 'carpentry', C[what].xp);
    sim.stats.planksUp = (sim.stats.planksUp || 0) + 1;
  }
  const c = edgeCentre(b);
  sim.bus.emit('barricaded', { what, x: c.x, y: c.y, door: isDoor(b) });
  return { ok: true };
}

/**
 * Why a piece cannot be taken off, or null. A hammer or a crowbar is quick; without one it can still be done by hand, slowly.
 * @param {any} sim
 * @param {any} b
 * @returns {string|null}
 */
export function removeBlocked(sim, b) {
  if (!isBarricaded(b)) return 'barNone';
  if (!reachable(sim, b)) return 'outOfReach';
  return null;
}

/**
 * Take the last piece off (the bar has filled): the tarp first if there is no other, else the newest plank. A plank comes back
 * three times in four, with 2 nails; sheet metal likewise with 4.
 * @param {any} sim
 * @param {any} b
 * @returns {{ok:boolean, why?:string}}
 */
export function takeOff(sim, b) {
  const why = removeBlocked(sim, b);
  if (why) return { ok: false, why };
  const C = sim.data.files.barricades, p = sim.player, bar = b.bar, c = edgeCentre(b);
  const drop = (id, qty) => putOnFloor(sim, makeItem(sim, id, { qty }), p.x, p.y);
  if (bar.pieces.length) {
    const piece = bar.pieces.pop();
    const metal = piece.k === 'metal';
    if (chance(sim.rng, C.remove.returnChance)) drop(metal ? 'sheet_metal' : 'plank', 1);
    drop('nails', metal ? C.metal.removeNails : C.remove.nails);
  } else if (bar.tarp) { bar.tarp = false; drop('tarp', 1); }
  settle(b);
  sim.bus.emit('barricadeOff', { x: c.x, y: c.y, door: isDoor(b) });
  return { ok: true };
}

/**
 * Does something like this carry, how many are bashing it right now?
 * @param {any} sim
 * @param {any} b
 * @returns {number}
 */
export function bashersOn(sim, b) {
  let n = 0;
  for (const z of sim.zombies) if (z.state === 'bash' && z.bash && z.bash.ref === b) n++;
  return n;
}

/**
 * Noise of work (hammering); the tarp is silent.
 * @param {any} sim
 * @param {'plank'|'metal'|'tarp'|'remove'} what
 * @param {any} b
 * @returns {void}
 */
export function workNoise(sim, what, b) {
  const r = barricadeNoise(sim, what);
  if (r > 0) { const c = edgeCentre(b); emitNoise(sim, c.x, c.y, r, 'hammer'); }
}
