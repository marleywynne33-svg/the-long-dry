/**
 * Furniture and prop records placed in the world. Shapes come from data/furniture.json and data/props.json.
 */
import { orientSize, orientRect, FACES } from './orient.js';
import { hash2 } from '../core/random.js';

/**
 * Highest point of a furniture recipe, in metres.
 * @param {any} def
 * @returns {number}
 */
export function recipeHeight(def) {
  let h = 0;
  for (const p of def.parts) h = Math.max(h, p.box ? p.box[5] : p.cyl[4]);
  return h;
}

function recipeFootprint(def) {
  let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity;
  for (const p of def.parts) {
    if (p.box) { u0 = Math.min(u0, p.box[0]); v0 = Math.min(v0, p.box[1]); u1 = Math.max(u1, p.box[3]); v1 = Math.max(v1, p.box[4]); }
    else { const [cu, cv, r] = p.cyl; u0 = Math.min(u0, cu - r); v0 = Math.min(v0, cv - r); u1 = Math.max(u1, cu + r); v1 = Math.max(v1, cv + r); }
  }
  return [u0, v0, u1, v1];
}

/**
 * Place a piece of furniture with its footprint's minimum corner on tile (x,y).
 * @param {import('./world.js').World} w
 * @param {Object<string, any>} defs furniture types
 * @param {string} type
 * @param {number} x
 * @param {number} y
 * @param {string} face S, E, N or W
 * @param {{building?:number, room?:number, z?:number}} [extra]
 * @returns {any}
 */
export function placeFurniture(w, defs, type, x, y, face, extra = {}) {
  const def = defs[type];
  if (!def) throw new Error('Unknown furniture "' + type + '".');
  if (!FACES.includes(face)) throw new Error('Furniture "' + type + '" has an unknown facing "' + face + '".');
  const [tw, td] = def.tiles;
  const [sx, sy] = orientSize(tw, td, face);
  const local = def.collide || recipeFootprint(def);
  const r = orientRect(local, tw, td, face);
  const rec = {
    id: w.furniture.length,
    type, def, face,
    x, y, w: sx, d: sy, z: extra.z || 0,
    solid: def.solid !== false,
    flat: !!def.flat,
    height: recipeHeight(def),
    collide: [x + r[0], y + r[1], x + r[2], y + r[3]],
    building: extra.building ?? -1,
    room: extra.room ?? -1,
  };
  w.furniture.push(rec);
  return rec;
}

function rotatePoint(a, b, rot) {
  switch (rot & 3) {
    case 1: return [-b, a];
    case 2: return [-a, -b];
    case 3: return [b, -a];
    default: return [a, b];
  }
}

/**
 * Place a prop centred at (x,y). rot turns it in 90 degree steps.
 * @param {import('./world.js').World} w
 * @param {Object<string, any>} defs prop types
 * @param {string} type
 * @param {number} x
 * @param {number} y
 * @param {number} [rot]
 * @param {{building?:number, variant?:number, z?:number}} [extra]
 * @returns {any}
 */
export function placeProp(w, defs, type, x, y, rot = 0, extra = {}) {
  const def = defs[type];
  if (!def) throw new Error('Unknown prop "' + type + '".');
  const variants = def.variants || 1;
  // A stamped block hashes from block-local positions (w.origin), so it looks the same wherever it sits.
  const [ox, oy] = w.origin || [0, 0];
  const variant = extra.variant ?? (hash2(Math.round((x - ox) * 16), Math.round((y - oy) * 16), w.seed) % variants);
  /** @type {any} */
  let collide = null;
  if (def.collide && def.collide.circle) collide = { circle: def.collide.circle };
  else if (def.collide && def.collide.rect) {
    const [x0, y0, x1, y1] = def.collide.rect;
    const p = rotatePoint(x0, y0, rot), q = rotatePoint(x1, y1, rot);
    collide = { rect: [x + Math.min(p[0], q[0]), y + Math.min(p[1], q[1]), x + Math.max(p[0], q[0]), y + Math.max(p[1], q[1])] };
  }
  const rec = {
    id: w.props.length,
    type, def, x, y, rot: rot & 3, variant,
    height: def.height || 1,
    flat: !!def.flat,
    collide,
    building: extra.building ?? -1,
    z: extra.z || 0,
  };
  w.props.push(rec);
  return rec;
}
