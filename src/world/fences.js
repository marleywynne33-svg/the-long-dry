/**
 * Edge features laid along paths (fences, rails) and doors or gates placed on single edges.
 */
import { FEATURE, ensureLevel, edgeIndexN, edgeIndexW, hasEdgeN, hasEdgeW } from './world.js';

/**
 * Every unit edge along an axis-aligned path of tile-corner points.
 * @param {number[][]} points [[x,y], ...]
 * @returns {{side:'N'|'W', x:number, y:number}[]}
 */
export function edgesAlongPath(points) {
  /** @type {{side:'N'|'W', x:number, y:number}[]} */
  const out = [];
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1];
    const [bx, by] = points[i];
    if (ax !== bx && ay !== by) throw new Error('Path segment ' + JSON.stringify([points[i - 1], points[i]]) + ' is not straight along x or y.');
    if (ay === by) {
      for (let x = Math.min(ax, bx); x < Math.max(ax, bx); x++) out.push({ side: 'N', x, y: ay });
    } else {
      for (let y = Math.min(ay, by); y < Math.max(ay, by); y++) out.push({ side: 'W', x: ax, y });
    }
  }
  return out;
}

/**
 * Set the wall type (and clear the feature) on one edge.
 * @param {import('./world.js').World} w
 * @param {'N'|'W'} side
 * @param {number} x
 * @param {number} y
 * @param {number} typeIdx
 * @param {number} [z]
 * @returns {void}
 */
export function setEdge(w, side, x, y, typeIdx, z = 0) {
  const L = ensureLevel(w, z);
  if (side === 'N') {
    if (!hasEdgeN(w, x, y)) throw new Error('Edge N ' + x + ',' + y + ' is off the map.');
    const i = edgeIndexN(w, x, y);
    L.edgeN[i] = typeIdx; L.featN[i] = FEATURE.none;
  } else {
    if (!hasEdgeW(w, x, y)) throw new Error('Edge W ' + x + ',' + y + ' is off the map.');
    const i = edgeIndexW(w, x, y);
    L.edgeW[i] = typeIdx; L.featW[i] = FEATURE.none;
  }
}

/**
 * Wall type index on an edge (0 = nothing).
 * @param {import('./world.js').World} w
 * @param {'N'|'W'} side
 * @param {number} x
 * @param {number} y
 * @param {number} [z]
 * @returns {number}
 */
export function edgeType(w, side, x, y, z = 0) {
  const L = w.levels[z];
  if (side === 'N') return hasEdgeN(w, x, y) ? L.edgeN[edgeIndexN(w, x, y)] : 0;
  return hasEdgeW(w, x, y) ? L.edgeW[edgeIndexW(w, x, y)] : 0;
}

/**
 * Feature code on an edge.
 * @param {import('./world.js').World} w
 * @param {'N'|'W'} side
 * @param {number} x
 * @param {number} y
 * @param {number} [z]
 * @returns {number}
 */
export function edgeFeature(w, side, x, y, z = 0) {
  const L = w.levels[z];
  if (side === 'N') return hasEdgeN(w, x, y) ? L.featN[edgeIndexN(w, x, y)] : 0;
  return hasEdgeW(w, x, y) ? L.featW[edgeIndexW(w, x, y)] : 0;
}

/**
 * Lay a fence (or rail) type along a path.
 * @param {import('./world.js').World} w
 * @param {string} typeId
 * @param {number[][]} points
 * @param {number} [z]
 * @returns {number} number of edges set
 */
export function layFence(w, typeId, points, z = 0) {
  const t = w.wallIndex.get(typeId);
  if (t === undefined) throw new Error('Unknown fence or wall type "' + typeId + '".');
  const edges = edgesAlongPath(points);
  for (const e of edges) setEdge(w, e.side, e.x, e.y, t, z);
  return edges.length;
}

/**
 * Put a window, door, opening or gate on an edge that already has a wall or fence.
 * Doors and gates get a door record (closed, unlocked).
 * @param {import('./world.js').World} w
 * @param {{side:'N'|'W', x:number, y:number, kind:string, hinge?:string, name?:string, building?:number}} o
 * @param {number} [z]
 * @returns {any|null} the door record, if one was made
 */
export function placeOpening(w, o, z = 0) {
  const feature = FEATURE[o.kind];
  if (!feature) throw new Error('Unknown opening kind "' + o.kind + '".');
  const L = ensureLevel(w, z);
  const typeIdx = edgeType(w, o.side, o.x, o.y, z);
  if (!typeIdx) throw new Error('A ' + o.kind + ' at ' + o.side + ' ' + o.x + ',' + o.y + ' has no wall or fence to sit in.');
  const i = o.side === 'N' ? edgeIndexN(w, o.x, o.y) : edgeIndexW(w, o.x, o.y);
  if (o.side === 'N') L.featN[i] = feature; else L.featW[i] = feature;
  if (o.kind !== 'door' && o.kind !== 'gate') return null;
  const door = {
    id: w.doors.length,
    side: o.side, x: o.x, y: o.y, z,
    kind: o.kind,
    name: o.name || (o.kind === 'gate' ? 'Gate' : 'Door'),
    hinge: o.hinge === 'end' ? 'end' : 'start',
    open: false,
    swing: 1,
    anim: 0,
    wallType: typeIdx,
    building: o.building ?? -1,
    locked: !!o.locked,
  };
  w.doors.push(door);
  if (o.side === 'N') L.doorN[i] = door.id + 1; else L.doorW[i] = door.id + 1;
  return door;
}
