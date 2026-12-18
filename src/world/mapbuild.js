/**
 * Build a World from a map file (data/maps/*.json) plus building templates and type data.
 * Order: terrain ops, buildings (floors, walls, openings, furniture), fences and gates, props, scatter, colliders.
 */
import { createWorld, ensureLevel, tileIndex, inBounds, edgeIndexN, edgeIndexW } from './world.js';
import { layFence, placeOpening } from './fences.js';
import { stampBuilding, stampUpper } from './templates.js';
import { mirrorTemplate } from './mirror.js';
import { placeProp, placeFurniture } from './objects.js';
import { rebuildColliders } from './colliders.js';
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
 * @param {number} [ox] where the block this op belongs to sits on the map
 * @param {number} [oy]
 * @returns {void}
 */
export function applyTerrainOp(w, op, z = 0, ox = 0, oy = 0) {
  const L = ensureLevel(w, z);
  const t = w.terrainIndex.get(op.t);
  if (t === undefined) throw new Error('Terrain op uses unknown terrain "' + op.t + '".');
  if (op.op === 'rect') {
    const [rx, ry, rw, rh] = op.rect, x0 = rx + ox, y0 = ry + oy;
    for (let y = y0; y < y0 + rh; y++) for (let x = x0; x < x0 + rw; x++) paint(w, L, x, y, t);
    if (op.roadLine !== undefined) w.roadLines.push({ y: op.roadLine + oy, x0, x1: x0 + rw });
    // A dashed line down a road that runs north to south: roadLineX is its x.
    if (op.roadLineX !== undefined) w.roadLines.push({ x: op.roadLineX + ox, y0, y1: y0 + rh });
  } else if (op.op === 'noise') {
    const [rx, ry, rw, rh] = op.rect, x0 = rx + ox, y0 = ry + oy;
    for (let y = y0; y < y0 + rh; y++) {
      for (let x = x0; x < x0 + rw; x++) {
        // Noise is sampled in block-local tiles, so a block looks the same wherever it sits.
        if (valueNoise((x - ox) * op.scale, (y - oy) * op.scale, w.seed ^ 0x51ed) > op.threshold) paint(w, L, x, y, t);
      }
    }
  } else if (op.op === 'line') {
    const half = op.width / 2;
    for (let i = 1; i < op.points.length; i++) {
      const ax = op.points[i - 1][0] + ox, ay = op.points[i - 1][1] + oy, bx = op.points[i][0] + ox, by = op.points[i][1] + oy;
      for (let y = Math.floor(Math.min(ay, by) - half - 1); y <= Math.ceil(Math.max(ay, by) + half + 1); y++) {
        for (let x = Math.floor(Math.min(ax, bx) - half - 1); x <= Math.ceil(Math.max(ax, bx) + half + 1); x++) {
          if (distToSegment(x + 0.5, y + 0.5, ax, ay, bx, by) <= half) paint(w, L, x, y, t);
        }
      }
    }
  } else if (op.op === 'ellipse') {
    const cx = op.at[0] + ox, cy = op.at[1] + oy, [rx, ry] = op.r;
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
 * Put everything a map file describes into the world, shifted by (ox, oy): terrain, buildings, fences,
 * props and scatter. Used for a map's blocks (another map stamped in whole) and for the map itself.
 * @param {import('./world.js').World} w
 * @param {any} data game data
 * @param {any} map the map file
 * @param {number} ox
 * @param {number} oy
 * @param {{furniture: Object<string, any>, props: Object<string, any>}} defs
 * @param {import('../core/random.js').Rng} rng
 * @returns {void}
 */
function stampMap(w, data, map, ox, oy, defs, rng) {
  for (const op of map.terrain || []) applyTerrainOp(w, op, 0, ox, oy);
  for (const b of map.buildings || []) {
    const t = data.buildings[b.template];
    if (!t) throw new Error('Map "' + map.id + '" uses unknown building "' + b.template + '".');
    // A map entry may recolour a template: wall (an exterior wall type) and roof (a colour), and `sign` (text).
    // `single: true` builds a two-storey design as it was before Milestone 6B: no upper floor, no stairs, the low roof.
    let tt = b.single && t.upper ? { ...t, upper: undefined, stairs: undefined } : t;
    tt = b.mirror ? mirrorTemplate(tt, b.mirror, defs.furniture) : tt;
    const recolour = (list) => (list || []).map((r) => (b.roof && r.recolour !== false ? { ...r, color: b.roof } : r));
    if (b.wall || b.roof) tt = { ...tt, exteriorWall: b.wall || tt.exteriorWall, roofs: recolour(tt.roofs), ...(tt.upper ? { upper: { ...tt.upper, roofs: tt.upper.roofs ? recolour(tt.upper.roofs) : undefined } } : {}) };
    const built = stampBuilding(w, tt, b.at[0] + ox, b.at[1] + oy, b.id || b.template, defs, 0);
    // `lock: ["Back door"]` locks that building's doors with those names (the map decides which are locked).
    for (const name of b.lock || []) for (const d of w.doors) if (d.building === built.index && d.name === name) d.locked = true;
  }
  for (const fence of map.fences || []) {
    layFence(w, fence.type, fence.path.map(([x, y]) => [x + ox, y + oy]), 0);
    for (const g of fence.gates || []) placeOpening(w, { side: g.edge, x: g.at[0] + ox, y: g.at[1] + oy, kind: 'gate', hinge: g.hinge, name: g.name }, 0);
  }
  for (const p of map.props || []) placeProp(w, defs.props, p.type, p.at[0] + ox, p.at[1] + oy, p.rot || 0);
  // Scenery furniture standing outdoors (cars, headstones, rail, silos): {type, at, face, repeat: {n, dx, dy}}.
  for (const f of map.furniture || []) {
    const rep = f.repeat || { n: 1, dx: 0, dy: 0 };
    for (let i = 0; i < rep.n; i++) placeFurniture(w, defs.furniture, f.type, f.at[0] + ox + rep.dx * i, f.at[1] + oy + rep.dy * i, f.face || 'S', {});
  }
  for (const s of map.scatter || []) {
    const [x0, y0, rw, rh] = s.rect;
    scatterProps(w, { ...s, rect: [x0 + ox, y0 + oy, rw, rh] }, defs.props, rng);
  }
}

/**
 * Build the world for a map. A map may list `blocks`: other maps stamped in whole at an offset, before
 * anything else, so a block's buildings, furniture, doors and containers keep the numbers they have
 * when that map is built alone (the Pryor place is the homestead map, stamped at 0,192).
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
  const defs = { furniture: f.furniture.types, props: f.props.types };
  /** Where each stamped block sits (the map screen and the loot guarantees use these). */
  w.blocks = [];
  w.districts = map.districts || null;
  w.streets = map.streets || null;
  w.spawnRules = map.spawn || null;
  for (const blk of map.blocks || []) {
    const sub = data.maps[blk.map];
    if (!sub) throw new Error('Map "' + mapId + '" stamps unknown block map "' + blk.map + '".');
    const [ox, oy] = blk.at, [bw, bh] = sub.size;
    if (ox < 0 || oy < 0 || ox + bw > w.width || oy + bh > w.height) throw new Error('Block "' + blk.map + '" does not fit on map "' + mapId + '".');
    // The block's own ground first (its default terrain over its whole rectangle), then its content.
    const gd = w.terrainIndex.get(sub.defaultTerrain);
    for (let y = oy; y < oy + bh; y++) for (let x = ox; x < ox + bw; x++) L.terrain[y * w.width + x] = gd;
    w.origin = [ox, oy];
    stampMap(w, data, sub, ox, oy, defs, rng);
    w.origin = [0, 0];
    // Props a block lists under `hide` stay in the list (so every later id is unchanged) but stop colliding
    // and are not drawn: the old map's road barriers, which sealed the Pryor place in, are opened this way.
    for (const h of blk.hide || []) {
      for (const p of w.props) {
        if (p.type !== h.type || p.x < ox + h.rect[0] || p.x > ox + h.rect[2] || p.y < oy + h.rect[1] || p.y > oy + h.rect[3]) continue;
        p.hidden = true; p.collide = null;
      }
    }
    w.blocks.push({ id: blk.id || blk.map, map: blk.map, name: sub.name, title: blk.title || sub.name, x: ox, y: oy, w: bw, h: bh });
  }
  stampMap(w, data, map, 0, 0, defs, rng);
  // Upper floors last (Milestone 6B): everything on them is numbered after the whole ground floor.
  w.floorCfg = f.floors;
  w.storey = f.floors.storey;
  for (const q of w.upperQueue || []) stampUpper(w, q.t, q.building, q.defs, f.floors);
  delete w.upperQueue;
  for (const d of w.doors) setDoorOpen(w, d, false, d.swing);
  rebuildColliders(w);
  w.start = { x: map.start.at[0], y: map.start.at[1], face: compassToAngle(map.start.face || 'S') };
  return w;
}

/**
 * The things lying on the ground when a map starts: its own `items` and those of its blocks (shifted).
 * @param {import('../core/data.js').GameData} data
 * @param {string} mapId
 * @returns {{type:string, at:number[], rot?:number, qty?:number}[]}
 */
export function mapItems(data, mapId) {
  const map = data.maps[mapId] || {};
  const out = [];
  for (const blk of map.blocks || []) {
    for (const it of (data.maps[blk.map] || {}).items || []) out.push({ ...it, at: [it.at[0] + blk.at[0], it.at[1] + blk.at[1]] });
  }
  for (const it of map.items || []) out.push(it);
  return out;
}
