/**
 * Crowds: after everyone has moved, zombies that overlap each other (or the player) are eased
 * apart, never through walls, so they never stack. Only part of each overlap is removed per step,
 * which keeps a crowd pressing on a doorway from jittering. Dead and downed zombies lie on the
 * ground and do not push.
 */
import { moveBody, bodyHeight } from '../world/stairs.js';

const CELL = 1;
const MOVE = { maxSubstep: 0.1, iterations: 4 };

function solid(z) {
  return z.state !== 'dead' && z.state !== 'down' && !z.climb && !z.dormant;
}

/** Bodies only touch when they are at about the same height (not one upstairs and one below, Milestone 6B). */
function sameHeight(w, a, b) {
  const st = w.storey || 2.7;
  return Math.abs(bodyHeight(a, st) - bodyHeight(b, st)) < 1;
}

/**
 * Push overlapping bodies apart.
 * @param {any} sim
 * @returns {number} how many overlapping pairs were found (for tests and debugging)
 */
export function separate(sim) {
  const zs = sim.zombies, sep = sim.data.files.zombies.separation, w = sim.world;
  // Bucket zombies into 1 m cells.
  const grid = sim.crowdGrid || (sim.crowdGrid = new Map());
  grid.clear();
  for (let i = 0; i < zs.length; i++) {
    const z = zs[i];
    if (!solid(z)) continue;
    const key = Math.floor(z.x / CELL) * 4096 + Math.floor(z.y / CELL);
    let list = grid.get(key);
    if (!list) { list = []; grid.set(key, list); }
    list.push(i);
  }
  let pairs = 0;
  for (let i = 0; i < zs.length; i++) {
    const a = zs[i];
    if (!solid(a)) continue;
    const cx = Math.floor(a.x / CELL), cy = Math.floor(a.y / CELL);
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        const list = grid.get(gx * 4096 + gy);
        if (!list) continue;
        for (const j of list) {
          if (j <= i) continue;
          const b = zs[j];
          const dx = b.x - a.x, dy = b.y - a.y, min = a.r + b.r;
          const d2 = dx * dx + dy * dy;
          if (d2 >= min * min || !sameHeight(w, a, b)) continue;
          pairs++;
          const d = Math.sqrt(d2) || 1e-4;
          const ux = d2 > 1e-8 ? dx / d : Math.cos(i + j), uy = d2 > 1e-8 ? dy / d : Math.sin(i + j);
          const push = (min - d) * sep.push * 0.5;
          moveBody(w, a, -ux * push, -uy * push, a.r, MOVE);
          moveBody(w, b, ux * push, uy * push, b.r, MOVE);
        }
      }
    }
  }
  // The player and zombies: zombies give way most of the distance, the player a little.
  const p = sim.player;
  if (!p.dead) {
    for (const z of zs) {
      if (!solid(z)) continue;
      const dx = p.x - z.x, dy = p.y - z.y, min = p.r + z.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min || !sameHeight(w, p, z)) continue;
      pairs++;
      const d = Math.sqrt(d2) || 1e-4;
      const ux = d2 > 1e-8 ? dx / d : 1, uy = d2 > 1e-8 ? dy / d : 0;
      const over = min - d;
      moveBody(w, z, -ux * over * (1 - sep.playerShare), -uy * over * (1 - sep.playerShare), z.r, MOVE);
      if (!p.down) moveBody(w, p, ux * over * sep.playerShare, uy * over * sep.playerShare, p.r, MOVE);
    }
  }
  return pairs;
}

/**
 * The player cannot walk into zombies: after the player moves, push the player back out of any
 * zombie they overlap (never through a wall). Called from player control.
 * @param {any} sim
 * @returns {void}
 */
export function keepPlayerOut(sim) {
  const p = sim.player, w = sim.world;
  for (let pass = 0; pass < 2; pass++) {
    for (const z of sim.zombies) {
      if (!solid(z)) continue;
      const dx = p.x - z.x, dy = p.y - z.y, min = p.r + z.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min || !sameHeight(w, p, z)) continue;
      const d = Math.sqrt(d2) || 1e-4;
      const ux = d2 > 1e-8 ? dx / d : 1, uy = d2 > 1e-8 ? dy / d : 0;
      moveBody(w, p, ux * (min - d), uy * (min - d), p.r, MOVE);
    }
  }
}
