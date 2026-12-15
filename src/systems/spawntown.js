/**
 * Where the zombies start in the town map (Milestone 5): about 250, shared out by district (town centre
 * 100, residential streets 90, outskirts 30, rural 30 by default; `?zombies=N` keeps the proportions).
 * Some wait indoors in shops and houses. Six of the rural ones start 25 to 45 m from the player so the
 * opening is not empty; none starts within 20 m of the player or inside the Pryor house. Positions come
 * only from the simulation's random generator, so the same seed gives the same crowd.
 */
import { range, nextFloat, int } from '../core/random.js';
import { isFree } from '../world/collision.js';
import { roomAt } from '../world/world.js';
import { reachableFrom } from '../ai/path.js';
import { addZombie } from './spawn.js';

/**
 * How many zombies the town map starts with unless told otherwise.
 * @param {any} w world
 * @returns {number}
 */
export function townCount(w) {
  return w.districts.reduce((n, d) => n + d.zombies, 0);
}

/**
 * Share n out across the districts in proportion to their quotas (largest remainder, so the total is exact).
 * @param {{zombies:number}[]} districts
 * @param {number} n
 * @returns {number[]}
 */
export function shareOut(districts, n) {
  const sum = districts.reduce((t, d) => t + d.zombies, 0) || 1;
  const exact = districts.map((d) => (d.zombies * n) / sum), counts = exact.map(Math.floor);
  let left = n - counts.reduce((t, c) => t + c, 0);
  const order = exact.map((e, i) => [e - Math.floor(e), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let k = 0; left > 0; k = (k + 1) % order.length, left--) counts[order[k][1]]++;
  return counts;
}

/**
 * Put n zombies into the town's districts.
 * @param {any} sim
 * @param {number} n
 * @returns {number} how many were placed
 */
export function spawnTown(sim, n) {
  const zd = sim.data.files.zombies, w = sim.world, p = sim.player, rules = w.spawnRules || {};
  const keep = rules.keepClear || { distance: zd.spawn.minDistance, buildings: [] };
  const banned = new Set((keep.buildings || []).map((id) => w.buildings.find((b) => b.id === id)).filter(Boolean).map((b) => b.index));
  const reach = reachableFrom(w, w.nav, p.x, p.y, zd.path);
  const counts = shareOut(w.districts, n);
  const L = w.levels[0];
  const okSpot = (x, y, wantInside) => {
    if (x < zd.spawn.edgeMargin || y < zd.spawn.edgeMargin || x > w.width - zd.spawn.edgeMargin || y > w.height - zd.spawn.edgeMargin) return false;
    if (Math.hypot(x - p.x, y - p.y) < keep.distance) return false;
    const tx = Math.floor(x), ty = Math.floor(y);
    if (!reach[ty * w.width + tx]) return false;
    const r = roomAt(w, tx, ty, 0);
    if (r >= 0 && banned.has(w.rooms[r].building)) return false;
    const indoors = r >= 0 && !w.rooms[r].outdoor;
    if (indoors !== wantInside) return false;
    if (!isFree(w, x, y, zd.radius + 0.05, 0)) return false;
    for (const o of sim.zombies) if (Math.hypot(o.x - x, o.y - y) < 1.2) return false;
    return true;
  };
  let placed = 0;
  w.districts.forEach((d, di) => {
    const areas = d.rects.map((r) => r[2] * r[3]), total = areas.reduce((t, a) => t + a, 0);
    // Tiles inside buildings in this district, for the ones that wait indoors.
    const indoor = [];
    for (const [rx, ry, rw, rh] of d.rects) for (let y = ry; y < ry + rh; y++) for (let x = rx; x < rx + rw; x++) {
      const r = L.room[y * w.width + x];
      if (r >= 0 && !w.rooms[r].outdoor) indoor.push([x, y]);
    }
    const nearLeft = rules.nearStart && rules.nearStart.district === d.id ? rules.nearStart.count : 0;
    for (let k = 0; k < counts[di]; k++) {
      const ring = k < nearLeft;
      const wantInside = !ring && indoor.length > 0 && nextFloat(sim.rng) < d.inside;
      for (let tries = 0; tries < 600; tries++) {
        let x, y;
        if (ring) {
          const a = range(sim.rng, 0, Math.PI * 2), rr = range(sim.rng, rules.nearStart.min, rules.nearStart.max);
          x = p.x + Math.cos(a) * rr; y = p.y + Math.sin(a) * rr;
        } else if (wantInside) {
          const t = indoor[int(sim.rng, 0, indoor.length - 1)];
          x = t[0] + range(sim.rng, 0.3, 0.7); y = t[1] + range(sim.rng, 0.3, 0.7);
        } else {
          let pick = nextFloat(sim.rng) * total, i = 0;
          while (i < areas.length - 1 && pick >= areas[i]) pick -= areas[i++];
          const [rx, ry, rw, rh] = d.rects[i];
          x = rx + nextFloat(sim.rng) * rw; y = ry + nextFloat(sim.rng) * rh;
        }
        if (!okSpot(x, y, wantInside)) continue;
        const z = addZombie(sim, x, y);
        z.homeX = x; z.homeY = y; z.district = d.id;
        placed++;
        break;
      }
    }
  });
  // Spread their first idle timers so they do not all set off at once.
  for (const z of sim.zombies) z.timer = range(sim.rng, 0, zd.wander.idleSeconds[1]) + int(sim.rng, 0, 2);
  return placed;
}
