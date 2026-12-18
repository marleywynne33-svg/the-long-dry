/**
 * What is under the mouse: a container (its 3D box as drawn), a body, an item on the ground, a door
 * or gate, a window, or else the floor tile. Things inside a building only count while you are in
 * it (otherwise its roof hides them). The line of sight through the mouse is traced into the scene
 * and the first thing it meets wins. Reads the simulation, changes nothing.
 */
import { worldToScreen, screenToGround } from '../render/camera.js';
import { floorId } from '../systems/containers.js';
import { roomAtPoint } from '../world/world.js';

/** Convex hull (monotone chain) of points [[x, y], ...]. */
function hull(pts) {
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], hi = [];
  for (const p of pts) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); }
  return lo.slice(0, -1).concat(hi.slice(0, -1));
}

/**
 * How near the camera the first point of a box is along the line of sight through screen point
 * (u, v) in world px: the larger, the nearer. -Infinity if the line misses the box. Along that line
 * x - y = u / 32 and x + y = (v + 32 z) / 16, so z decides where you are; larger x + y + z is nearer.
 * @param {number} u
 * @param {number} v
 * @param {number[]} b [x0, y0, x1, y1]
 * @param {number} z0
 * @param {number} z1
 * @returns {number}
 */
export function rayBoxFront(u, v, b, z0, z1) {
  const d = u / 32;
  // x(z) = (s(z) + d) / 2, y(z) = (s(z) - d) / 2 with s(z) = (v + 32 z) / 16 = v / 16 + 2 z.
  let lo = z0, hi = z1;
  const clip = (c0, c1, k) => { // keep z where c0 <= k(z) <= c1, k(z) = a + z (slope 1)
    lo = Math.max(lo, c0 - k); hi = Math.min(hi, c1 - k);
  };
  clip(b[0], b[2], (v / 16 + d) / 2);
  clip(b[1], b[3], (v / 16 - d) / 2);
  if (lo > hi) return -Infinity;
  return v / 16 + 2 * hi + hi;
}

/**
 * Screen outline of a world box [x0, y0, x1, y1] from z0 to z1 (metres).
 * @param {any} cam
 * @param {number[]} b
 * @param {number} z0
 * @param {number} z1
 * @returns {number[][]}
 */
export function boxOutline(cam, b, z0, z1) {
  const pts = [];
  for (const x of [b[0], b[2]]) for (const y of [b[1], b[3]]) for (const z of [z0, z1]) { const s = worldToScreen(cam, x, y, z); pts.push([s.sx, s.sy]); }
  return hull(pts);
}

/** The building a point is in (by its room), or -1 outdoors. */
function buildingAt(w, x, y) {
  const r = roomAtPoint(w, x, y);
  return r >= 0 && !w.rooms[r].outdoor ? w.rooms[r].building : -1;
}

/**
 * Find what is under the mouse (CSS px over the canvas).
 * @param {any} game
 * @param {number} mx
 * @param {number} my
 * @returns {{kind:string, id?:string, index?:number, uid?:number, x:number, y:number}|null}
 */
export function pickAt(game, mx, my) {
  const sim = game.sim, w = sim.world, cam = game.renderer.camera, p = sim.player;
  const here = buildingAt(w, p.x, p.y);
  const visible = (x, y) => { const b = buildingAt(w, x, y); return b < 0 || b === here; };
  const near = (x, y) => Math.abs(x - p.x) < 30 && Math.abs(y - p.y) < 30;
  // The mouse in world px, then each thing by how near the camera the line of sight meets it.
  const u = (mx * cam.dpr - cam.tx) / cam.scale, v = (my * cam.dpr - cam.ty) / cam.scale;
  let best = null, bestDepth = -Infinity;
  const hit = (cand, depth) => { if (depth > bestDepth) { best = cand; bestDepth = depth; } };
  // Small things on the ground: a little target around each, counted just above the floor.
  for (const it of sim.items) {
    if (!near(it.x, it.y) || !visible(it.x, it.y)) continue;
    const s = worldToScreen(cam, it.x, it.y, 0.05);
    if (Math.hypot(s.sx - mx, s.sy - my) < Math.max(10, (14 * cam.scale) / cam.dpr)) hit({ kind: 'item', uid: it.uid, x: it.x, y: it.y }, it.x + it.y + 0.4);
  }
  for (const z of sim.zombies) {
    if (z.state !== 'dead' || !near(z.x, z.y) || !visible(z.x, z.y) || !z.seenByPlayer) continue;
    const bx = z.x - Math.cos(z.facing) * 0.8, by = z.y - Math.sin(z.facing) * 0.8;
    hit({ kind: 'body', id: 'z:' + z.id, x: bx, y: by }, rayBoxFront(u, v, [bx - 0.55, by - 0.55, bx + 0.55, by + 0.55], 0, 0.35));
  }
  for (const c of sim.containers.values()) {
    if (c.kind === 'body' || !near(c.x, c.y) || !visible(c.x, c.y)) continue;
    const h = c.ref && c.ref.height ? Math.min(2.2, c.ref.height) : 1;
    hit({ kind: 'container', id: c.id, x: c.x, y: c.y }, rayBoxFront(u, v, c.box, 0, h));
  }
  // The tank and trough (water props).
  for (const src of sim.water.values()) {
    if (src.kind !== 'tank' && src.kind !== 'trough' && src.kind !== 'collector') continue;
    const cx = (src.box[0] + src.box[2]) / 2, cy = (src.box[1] + src.box[3]) / 2;
    if (!near(cx, cy)) continue;
    hit({ kind: 'water', id: src.id, x: cx, y: cy }, rayBoxFront(u, v, src.box, 0, src.kind === 'tank' ? 2.1 : src.kind === 'collector' ? 1.3 : 0.6));
  }
  // Beds and couches (to sleep on).
  for (const b of (sim.beds || new Map()).values()) {
    const cx = (b.box[0] + b.box[2]) / 2, cy = (b.box[1] + b.box[3]) / 2;
    if (!near(cx, cy) || !visible(cx, cy)) continue;
    hit({ kind: 'bed', id: b.id, x: cx, y: cy }, rayBoxFront(u, v, b.box, 0, b.where === 'couch' ? 0.9 : 0.5));
  }
  // Furniture that is no container or bed but can be taken apart. It loses to anything else under the mouse (an item at its foot, a door).
  const dis = sim.data.files.dismantle.types, util = sim.data.files.utilities.pickTypes;
  for (const f of w.furniture) {
    if (f.removed || f.flat || !(dis[f.type] || util.includes(f.type)) || !near(f.x, f.y) || !visible(f.x, f.y)) continue;
    if (sim.containers.has('f:' + f.id) || (sim.beds && sim.beds.has('b:' + f.id))) continue;
    hit({ kind: 'furniture', id: f.id, x: (f.collide[0] + f.collide[2]) / 2, y: (f.collide[1] + f.collide[3]) / 2 }, rayBoxFront(u, v, f.collide, 0, Math.min(2.2, f.height || 1)) - 3);
  }
  for (const s of w.structs || []) {
    if (s.broken || !near(s.x, s.y)) continue;
    const b = s.side === 'N' ? [s.x, s.y - 0.06, s.x + 1, s.y + 0.06] : [s.x - 0.06, s.y, s.x + 0.06, s.y + 1];
    hit({ kind: 'struct', index: s.index, x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2 }, rayBoxFront(u, v, b, 0, s.type === 'wall' ? 2.4 : s.type === 'tallfence' ? 1.8 : 1.2) - 0.3);
  }
  for (const t of sim.traps || []) {
    if (!near(t.x, t.y) || !visible(t.x, t.y)) continue;
    const s = worldToScreen(cam, t.x, t.y, 0.05);
    if (Math.hypot(s.sx - mx, s.sy - my) < Math.max(14, (24 * cam.scale) / cam.dpr)) hit({ kind: 'trap', id: t.id, x: t.x, y: t.y }, t.x + t.y + 0.5);
  }
  w.doors.forEach((d, i) => {
    if (d.removed || !near(d.x, d.y)) return;
    const b = d.side === 'N' ? [d.x, d.y - 0.12, d.x + (d.width || 1), d.y + 0.12] : [d.x - 0.12, d.y, d.x + 0.12, d.y + (d.width || 1)];
    hit({ kind: 'door', index: i, x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2 }, rayBoxFront(u, v, b, 0, d.kind === 'gate' ? 1.2 : 2.1));
  });
  w.windows.forEach((win, i) => {
    if (!near(win.x, win.y)) return;
    const b = win.side === 'N' ? [win.x + 0.15, win.y - 0.1, win.x + 0.85, win.y + 0.1] : [win.x - 0.1, win.y + 0.15, win.x + 0.1, win.y + 0.85];
    hit({ kind: 'window', index: i, x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2 }, rayBoxFront(u, v, b, 0.9, 2.0));
  });
  if (best) return best;
  const g = screenToGround(cam, mx, my);
  const creek = 'creek:' + Math.floor(g.x) + ',' + Math.floor(g.y);
  if (sim.water.has(creek)) return { kind: 'water', id: creek, x: g.x, y: g.y };
  return { kind: 'floor', id: floorId(Math.floor(g.x), Math.floor(g.y), sim.player.z || 0), x: g.x, y: g.y };
}
