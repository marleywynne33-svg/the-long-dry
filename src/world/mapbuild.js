/**
 * Build a World from a map file (data/maps/*.json) plus building templates and type data.
 * Order: terrain ops, buildings (floors, walls, openings, furniture), fences and gates, props, scatter, colliders.
 */
import { createWorld, ensureLevel, tileIndex, inBounds, edgeIndexN, edgeIndexW } from './world.js';
import { layFence, placeOpening } from './fences.js';
import { stampBuilding } from './templates.js';
import { placeProp } from './objects.js';
import { buildColliders } from './colliders.js';
import { compassToAngle } from './orient.js';
import { valueNoise, nextFloat } from '../core/random.js';
import { setDoorOpen } from './doors.js';

function paint(w, L, x, y, t) {
  if (inBounds(w, x, y)) L.terrain[tileIndex(w, x, y)] = t;
}

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const k = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + dx * k), py - (ay + dy * k));
}

/**
 * Apply one terrain operation.
 * @param {import('./world.js').World} w
 * @param {any} op
 * @param {number} z
 * @returns {void}
 */
export function applyTerrainOp(w, op, z = 0) {
  const L = ensureLevel(w, z);
  const t = w.terrainIndex.get(op.t);
  if (t === undefined) throw new Error('Terrain op uses unknown terrain "' + op.t + '".');
  if (op.op === 'rect') {
    const [x0, y0, rw, rh] = op.rect;
    for (let y = y0; y < y0 + rh; y++) for (let x = x0; x < x0 + rw; x++) paint(w, L, x, y, t);
    if (op.roadLine !== undefined) w.roadLines.push({ y: op.roadLine, x0, x1: x0 + rw });
  } else if (op.op === 'noise') {
    const [x0, y0, rw, rh] = op.rect;
    for (let y = y0; y < y0 + rh; y++) {
      for (let x = x0; x < x0 + rw; x++) {
        if (valueNoise(x * op.scale, y * op.scale, w.seed ^ 0x51ed) > op.threshold) paint(w, L, x, y, t);
      }
    }
  } else if (op.op === 'line') {
    const half = op.width / 2;
    for (let i = 1; i < op.points.length; i++) {
      const [ax, ay] = op.points[i - 1], [bx, by] = op.points[i];
      for (let y = Math.floor(Math.min(ay, by) - half - 1); y <= Math.ceil(Math.max(ay, by) + half + 1); y++) {
        for (let x = Math.floor(Math.min(ax, bx) - half - 1); x <= Math.ceil(Math.max(ax, bx) + half + 1); x++) {
          if (distToSegment(x + 0.5, y + 0.5, ax, ay, bx, by) <= half) paint(w, L, x, y, t);
        }
      }
    }
  } else if (op.op === 'ellipse') {
    const [cx, cy] = op.at, [rx, ry] = op.r;
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) paint(w, L, x, y, t);
      }
    }
  } else {
    throw new Error('Unknown terrain op "' + op.op + '".');
  }
}

function nearAnything(w, x, y, clearance) {
  for (const p of w.props) if (Math.hypot(p.x - x, p.y - y) < clearance + (p.collide && p.collide.circle ? p.collide.circle : 0.8)) return true;
  for (const f of w.furniture) {
    if (x > f.collide[0] - clearance && x < f.collide[2] + clearance && y > f.collide[1] - clearance && y < f.collide[3] + clearance) return true;
  }
  const L = w.levels[0];
  const r = Math.ceil(clearance) + 1;
  for (let ty = Math.floor(y) - r; ty <= Math.floor(y) + r + 1; ty++) {
    for (let tx = Math.floor(x) - r; tx <= Math.floor(x) + r; tx++) {
      if (tx < 0 || ty < 0 || tx >= w.width || ty > w.height) continue;
      if (L.edgeN[edgeIndexN(w, tx, ty)] && distToSegment(x, y, tx, ty, tx + 1, ty) < clearance) return true;
    }
  }
  for (let ty = Math.floor(y) - r; ty <= Math.floor(y) + r; ty++) {
    for (let tx = Math.floor(x) - r; tx <= Math.floor(x) + r + 1; tx++) {
      if (tx < 0 || ty < 0 || tx > w.width || ty >= w.height) continue;
      if (L.edgeW[edgeIndexW(w, tx, ty)] && distToSegment(x, y, tx, ty, tx, ty + 1) < clearance) return true;
    }
  }
  return false;
}

/**
 * Scatter props on allowed terrain, keeping clear of walls, fences, furniture, other props and gates.
 * @param {import('./world.js').World} w
 * @param {any} s scatter op
 * @param {Object<string, any>} propDefs
 * @param {import('../core/random.js').Rng} rng
 * @returns {number} how many were placed
 */
export function scatterProps(w, s, propDefs, rng) {
  const L = w.levels[0];
  const allowed = new Set(s.on.map((id) => w.terrainIndex.get(id)));
  const [x0, y0, rw, rh] = s.rect;
  let placed = 0;
  for (let tries = 0; tries < s.count * 30 && placed < s.count; tries++) {
    const x = x0 + nextFloat(rng) * rw, y = y0 + nextFloat(rng) * rh;
    const ti = tileIndex(w, Math.floor(x), Math.floor(y));
    if (!allowed.has(L.terrain[ti]) || L.room[ti] !== -1) continue;
    if (nearAnything(w, x, y, s.clearance)) continue;
    placeProp(w, propDefs, s.type, x, y, 0);
    placed++;
  }
  return placed;
}

/**
 * Build the world for a map.
 * @param {import('../core/data.js').GameData} data
 * @param {string} mapId
 * @param {number} seed
 * @param {import('../core/random.js').Rng} rng
 * @returns {import('./world.js').World}
 */
export function buildWorld(data, mapId, seed, rng) {
  const map = data.maps[mapId];
  if (!map) throw new Error('No map called "' + mapId + '".');
  const f = data.files;
  const w = createWorld({ width: map.size[0], height: map.size[1], chunkSize: map.chunkSize, seed, terrainTypes: f.terrain.types, wallTypes: f.walls.types });
  w.mapId = map.id;
  w.mapName = map.name;
  w.edgeConfig = { frame: f.walls.frameWidth, doorThickness: f.walls.door.panelThickness };
  for (const z of map.levels) ensureLevel(w, z);
  const L = w.levels[0];
  const def = w.terrainIndex.get(map.defaultTerrain);
  if (def === undefined) throw new Error('Unknown default terrain "' + map.defaultTerrain + '".');
  L.terrain.fill(def);
  for (const op of map.terrain) applyTerrainOp(w, op, 0);

  const defs = { furniture: f.furniture.types, props: f.props.types };
  for (const b of map.buildings) {
    const t = data.buildings[b.template];
    if (!t) throw new Error('Map "' + mapId + '" uses unknown building "' + b.template + '".');
    stampBuilding(w, t, b.at[0], b.at[1], b.id || b.template, defs, 0);
  }
  for (const fence of map.fences) {
    layFence(w, fence.type, fence.path, 0);
    for (const g of fence.gates || []) placeOpening(w, { side: g.edge, x: g.at[0], y: g.at[1], kind: 'gate', hinge: g.hinge, name: g.name }, 0);
  }
  for (const p of map.props) placeProp(w, defs.props, p.type, p.at[0], p.at[1], p.rot || 0);
  for (const s of map.scatter || []) scatterProps(w, s, defs.props, rng);
  for (const d of w.doors) setDoorOpen(w, d, false, d.swing);
  w.colliders = buildColliders(w);
  w.start = { x: map.start.at[0], y: map.start.at[1], face: compassToAngle(map.start.face || 'S') };
  return w;
}
