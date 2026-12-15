/**
 * Taking furniture apart (Milestone 6, data/dismantle.json). Right-click a piece: it must be empty; a saw does it (or a hammer, at
 * twice the time, for wood); metal shelving and cabinets need a screwdriver or a wrench. It carries 10 m of noise. What comes out lands
 * on the floor where it stood, and the furniture is gone for good: sim.removed lists the ids so a save keeps them gone.
 */
import { makeItem } from '../entities/items.js';
import { putOnFloor } from './containers.js';
import { emitNoise } from './noise.js';
import { hasTool } from './materials.js';
import { addXp, skillBonus } from './skills.js';
import { removeFurniture } from '../world/removal.js';

/**
 * The dismantling rules for a piece of furniture, or null if it cannot be taken apart.
 * @param {any} sim
 * @param {any} f furniture record
 * @returns {{seconds:number, tool:string, gives:{item:string, qty:number}[]}|null}
 */
export function dismantleDef(sim, f) {
  return sim.data.files.dismantle.types[f.type] || null;
}

/**
 * A furniture record by id.
 * @param {any} sim
 * @param {number} id
 * @returns {any|null}
 */
export function furnitureById(sim, id) {
  return sim.world.furniture[id] || null;
}

/**
 * Is the player close enough to a piece of furniture to take it apart?
 * @param {any} sim
 * @param {any} f
 * @returns {boolean}
 */
function near(sim, f) {
  const p = sim.player, b = f.collide, R = sim.data.files.dismantle.reach;
  const dx = Math.max(b[0] - p.x, 0, p.x - b[2]), dy = Math.max(b[1] - p.y, 0, p.y - b[3]);
  return Math.hypot(dx, dy) <= R;
}

/**
 * Why this cannot be taken apart now (a key into text.inventory.why), or null.
 * @param {any} sim
 * @param {any} f
 * @returns {string|null}
 */
export function dismantleBlocked(sim, f) {
  const def = f && !f.removed ? dismantleDef(sim, f) : null;
  if (!f || f.removed) return 'gone';
  if (!def) return 'dismNo';
  if (!near(sim, f)) return 'outOfReach';
  const c = sim.containers.get('f:' + f.id);
  if (c && (!c.searched || c.items.length)) return 'dismNotEmpty';
  if (sim.player.sleep) return 'readAsleep';
  const T = sim.data.files.dismantle.tools[def.tool];
  if (!T.some((id) => hasTool(sim, id))) return def.tool === 'metal' ? 'dismNeedDriver' : 'dismNeedSaw';
  return null;
}

/**
 * Seconds the work takes: slower with only a hammer for wood, quicker with Carpentry.
 * @param {any} sim
 * @param {any} f
 * @returns {number}
 */
export function dismantleSeconds(sim, f) {
  const def = dismantleDef(sim, f), C = sim.data.files.dismantle;
  if (!def) return 1;
  const slow = def.tool === 'wood' && !hasTool(sim, 'saw') ? C.hammerSlower : 1;
  return def.seconds * slow * Math.max(0.2, 1 - skillBonus(sim, 'carpentry', 'speed'));
}

/**
 * Noise at the start of the work.
 * @param {any} sim
 * @param {any} f
 * @returns {void}
 */
export function dismantleNoise(sim, f) {
  emitNoise(sim, (f.collide[0] + f.collide[2]) / 2, (f.collide[1] + f.collide[3]) / 2, sim.data.files.dismantle.noise, 'dismantle');
}

/**
 * Take the furniture away from the world: out of collision and sight, out of the container and bed lists.
 * @param {any} sim
 * @param {any} f
 * @returns {void}
 */
export function takeAway(sim, f) {
  removeFurniture(sim.world, f);
  sim.containers.delete('f:' + f.id);
  if (sim.beds) sim.beds.delete('b:' + f.id);
  if (!sim.removed.includes(f.id)) sim.removed.push(f.id);
}

/**
 * The bar has filled: check again, then take it apart. Its materials land where it stood and Carpentry earns 10.
 * @param {any} sim
 * @param {number} id furniture id
 * @returns {{ok:boolean, why?:string}}
 */
export function dismantle(sim, id) {
  const f = furnitureById(sim, id), why = dismantleBlocked(sim, f);
  if (why) return { ok: false, why };
  const def = dismantleDef(sim, f);
  const cx = (f.collide[0] + f.collide[2]) / 2, cy = (f.collide[1] + f.collide[3]) / 2;
  takeAway(sim, f);
  let n = 0;
  for (const g of def.gives) {
    const d = sim.data.files.items.items.find((i) => i.id === g.item);
    for (let left = g.qty; left > 0;) {
      const take = Math.min(left, d.stack);
      putOnFloor(sim, makeItem(sim, g.item, { qty: take }), cx + ((n % 3) - 1) * 0.42, cy + (Math.floor(n++ / 3) % 3 - 1) * 0.36);
      left -= take;
    }
  }
  addXp(sim, 'carpentry', sim.data.files.skills.xp.dismantle);
  sim.bus.emit('dismantled', { id, type: f.type, x: cx, y: cy });
  return { ok: true };
}
