/**
 * Would building this seal the player in? A flood fill over the tiles from where the player stands, through every opening, door
 * and gate (a door is a way out, and so is a barricaded one: it can be taken off), stopping at walls, fences, windows, water and
 * the cells or edge about to be built. If the fill runs out before it has covered a town's worth of ground, there is no way out.
 */
import { edgeIndexN, edgeIndexW, FEATURE } from '../world/world.js';

/** Is the step from tile (x, y) to its neighbour blocked? */
function stepBlocked(w, x, y, dx, dy, newEdges) {
  const L = w.levels[0];
  const isN = dy !== 0;
  const ex = dx > 0 ? x + 1 : dx < 0 ? x : x, ey = dy > 0 ? y + 1 : dy < 0 ? y : y;
  const side = isN ? 'N' : 'W';
  for (const e of newEdges) if (e.side === side && e.x === ex && e.y === ey) return !e.door;
  const i = isN ? edgeIndexN(w, ex, ey) : edgeIndexW(w, ex, ey);
  const type = isN ? L.edgeN[i] : L.edgeW[i];
  if (!type || !w.wallTypes[type].blocksMove) return false;
  const feat = isN ? L.featN[i] : L.featW[i];
  return !(feat === FEATURE.door || feat === FEATURE.gate || feat === FEATURE.opening);
}

/**
 * True if, with these cells and edges built, the player could not get out.
 * @param {any} sim
 * @param {number[][]} cells [x, y] tiles that become solid
 * @param {{side:string, x:number, y:number, door:boolean}[]} edges
 * @param {number} limit tiles that count as "out"
 * @returns {boolean}
 */
export function sealedIn(sim, cells, edges, limit) {
  const w = sim.world, p = sim.player;
  const blocked = new Set(cells.map((c) => c[0] + ',' + c[1]));
  const sx = Math.floor(p.x), sy = Math.floor(p.y);
  if (blocked.has(sx + ',' + sy)) return false;
  const seen = new Set([sx + ',' + sy]), queue = [[sx, sy]];
  const nav = w.nav;
  for (let h = 0; h < queue.length; h++) {
    const [x, y] = queue[h];
    if (seen.size >= limit) return false;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
      if (nx < 0 || ny < 0 || nx >= w.width || ny >= w.height) return false;
      if (seen.has(k) || blocked.has(k)) continue;
      if (nav && nav.water[ny * w.width + nx]) continue;
      if (stepBlocked(w, x, y, dx, dy, edges)) continue;
      seen.add(k); queue.push([nx, ny]);
    }
  }
  return true;
}
