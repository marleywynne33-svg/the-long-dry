/**
 * Can tripwires (Milestone 6). Set one across a way in: it is a wire about 1.5 m long with a tin at each end. A zombie that walks
 * into it rattles the tins, heard 12 m; the trap is then spent and drops its two empty cans and its wire on the floor. You can take
 * it up again before that. sim.traps = [{id, x, y, dx, dy}] (dx, dy: half of the wire, from the middle to one end).
 */
import { makeItem } from '../entities/items.js';
import { addToList } from '../entities/items.js';
import { putOnFloor } from './containers.js';
import { emitNoise } from './noise.js';

/**
 * Why a tripwire cannot be set here, or null.
 * @param {any} sim
 * @param {number} uid
 * @returns {string|null}
 */
export function setTrapBlocked(sim, uid) {
  const p = sim.player;
  if (!p.inv.some((i) => i.uid === uid && i.id === 'can_tripwire')) return 'gone';
  if (p.sleep) return 'readAsleep';
  return null;
}

/**
 * The bar has filled: lay the wire across in front of you, square to the way you face.
 * @param {any} sim
 * @param {number} uid
 * @returns {{ok:boolean, why?:string}}
 */
export function setTrap(sim, uid) {
  const why = setTrapBlocked(sim, uid);
  if (why) return { ok: false, why };
  const p = sim.player;
  p.inv.splice(p.inv.findIndex((i) => i.uid === uid), 1);
  const x = p.x + Math.cos(p.facing) * 0.9, y = p.y + Math.sin(p.facing) * 0.9;
  sim.nextTrap = (sim.nextTrap || 0) + 1;
  sim.traps.push({ id: sim.nextTrap, x, y, dx: -Math.sin(p.facing) * 0.75, dy: Math.cos(p.facing) * 0.75 });
  sim.bus.emit('trapSet', { x, y });
  return { ok: true };
}

/**
 * Pick a tripwire up again.
 * @param {any} sim
 * @param {number} id
 * @returns {{ok:boolean, why?:string}}
 */
export function takeUpTrap(sim, id) {
  const i = sim.traps.findIndex((t) => t.id === id);
  if (i < 0) return { ok: false, why: 'gone' };
  const t = sim.traps[i];
  if (Math.hypot(t.x - sim.player.x, t.y - sim.player.y) > 2) return { ok: false, why: 'outOfReach' };
  sim.traps.splice(i, 1);
  addToList(sim.data, sim.player.inv, makeItem(sim, 'can_tripwire'));
  return { ok: true };
}

/** How far a point is from a trap's wire. */
function distToWire(t, x, y) {
  const ax = t.x - t.dx, ay = t.y - t.dy, bx = t.x + t.dx, by = t.y + t.dy;
  const vx = bx - ax, vy = by - ay, len2 = vx * vx + vy * vy || 1e-9;
  const k = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / len2));
  return Math.hypot(x - (ax + vx * k), y - (ay + vy * k));
}

/**
 * Check every trap against the zombies that are up and about.
 * @param {any} sim
 * @returns {void}
 */
export function stepTraps(sim) {
  if (!sim.traps.length) return;
  const R = sim.data.files.crafting.trap;
  for (let i = sim.traps.length - 1; i >= 0; i--) {
    const t = sim.traps[i];
    for (const z of sim.zombies) {
      if (z.dormant || z.state === 'dead' || z.state === 'down' || Math.abs(z.x - t.x) > 3 || Math.abs(z.y - t.y) > 3) continue;
      if (distToWire(t, z.x, z.y) > R.triggerRadius * 0.5 + z.r * 0.4) continue;
      sim.traps.splice(i, 1);
      emitNoise(sim, t.x, t.y, R.rattleRadius, 'tripwire');
      for (let k = 0; k < 2; k++) putOnFloor(sim, makeItem(sim, 'empty_can'), t.x + (k ? 0.25 : -0.25), t.y);
      putOnFloor(sim, makeItem(sim, 'wire'), t.x + 0.2, t.y);
      sim.bus.emit('tripwire', { x: t.x, y: t.y, id: z.id });
      break;
    }
  }
}
