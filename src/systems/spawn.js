/**
 * Putting zombies into the world: a new game scatters them outdoors in a ring 20 to 35 m from the
 * player (minDistance, maxDistance), so they are about the place but not on top of you; never on
 * anything or each other, and only where they could find a way to the player (outside the
 * boundary fences does not count). Scenarios can place them exactly.
 */
import { range, int } from '../core/random.js';
import { isFree } from '../world/collision.js';
import { roomAt } from '../world/world.js';
import { createZombie } from '../entities/zombie.js';
import { reachableFrom } from '../ai/path.js';
import { spawnTown } from './spawntown.js';

/**
 * Add one zombie at a point (the nearest free spot is not searched for: the caller checks).
 * @param {any} sim
 * @param {number} x
 * @param {number} y
 * @param {number} [facing]
 * @returns {any}
 */
export function addZombie(sim, x, y, facing) {
  const zd = sim.data.files.zombies;
  const id = sim.nextZombieId++;
  const z = createZombie(id, x, y, facing ?? range(sim.rng, -Math.PI, Math.PI), zd, sim.rng);
  sim.zombies.push(z);
  return z;
}

/**
 * Scatter n zombies outdoors, away from the player. Returns how many were placed (fewer only if
 * the map has no room).
 * @param {any} sim
 * @param {number} n
 * @param {{at:number[], radius:number, minDistance:number}|null} [area] scatter only within this circle
 * @returns {number}
 */
export function spawnZombies(sim, n, area = null) {
  if (sim.world.districts && !area) return spawnTown(sim, n);
  const zd = sim.data.files.zombies, s = zd.spawn, w = sim.world, p = sim.player;
  const minD = area ? area.minDistance : s.minDistance;
  const reach = reachableFrom(w, w.nav, p.x, p.y, zd.path);
  let placed = 0;
  for (let tries = 0; placed < n && tries < s.attempts + n * 40; tries++) {
    let x, y;
    if (area) {
      const a = range(sim.rng, 0, Math.PI * 2), r = Math.sqrt(range(sim.rng, 0, 1)) * area.radius;
      x = area.at[0] + Math.cos(a) * r; y = area.at[1] + Math.sin(a) * r;
      if (x < s.edgeMargin || y < s.edgeMargin || x > w.width - s.edgeMargin || y > w.height - s.edgeMargin) continue;
    } else {
      // A ring round the player: far enough not to be on top of you, near enough to be met.
      const a = range(sim.rng, 0, Math.PI * 2);
      const r = Math.sqrt(range(sim.rng, (s.minDistance / s.maxDistance) ** 2, 1)) * s.maxDistance;
      x = p.x + Math.cos(a) * r; y = p.y + Math.sin(a) * r;
      if (x < s.edgeMargin || y < s.edgeMargin || x > w.width - s.edgeMargin || y > w.height - s.edgeMargin) continue;
    }
    if (Math.hypot(x - p.x, y - p.y) < minD) continue;
    // Only where there is some way (perhaps through a door or window) to the player.
    if (!reach[Math.floor(y) * w.width + Math.floor(x)]) continue;
    if (s.outdoorsOnly) {
      const r = roomAt(w, Math.floor(x), Math.floor(y), 0);
      if (r >= 0 && !w.rooms[r].outdoor) continue;
    }
    if (!isFree(w, x, y, zd.radius + 0.05, 0)) continue;
    let clash = false;
    for (const o of sim.zombies) if (Math.hypot(o.x - x, o.y - y) < 1.2) { clash = true; break; }
    if (clash) continue;
    addZombie(sim, x, y);
    placed++;
  }
  // Spread their first idle timers so they do not all set off at once.
  for (const z of sim.zombies) z.timer = range(sim.rng, 0, zd.wander.idleSeconds[1]) + int(sim.rng, 0, 2);
  return placed;
}
