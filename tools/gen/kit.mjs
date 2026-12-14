/**
 * Small helpers for authoring furniture recipes and building templates as data (Milestone 5). The
 * generators in tools/gen write their results into data/ (furniture.json, buildings/*.json,
 * maps/carrow.json); the JSON is the truth the game reads, so it can be edited by hand afterwards.
 * Run them all with: node tools/gen/all.mjs
 */

/** A small seeded random generator, so a regenerated file is the same file. */
export function lcg(seedText) {
  let h = 2166136261;
  for (const ch of seedText) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  let s = h >>> 0;
  const next = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  next.pick = (list) => list[Math.floor(next() * list.length) % list.length];
  next.range = (a, b) => a + next() * (b - a);
  return next;
}

/** A box part: [x0,y0,z0,x1,y1,z1] in local metres. */
export const box = (x0, y0, z0, x1, y1, z1, c, decals) => ({ box: [x0, y0, z0, x1, y1, z1].map(round), c, ...(decals && decals.length ? { decals } : {}) });

/** A cylinder part: centre (cu,cv), radius r, from z0 to z1. */
export const cyl = (cu, cv, r, z0, z1, c, extra = {}) => ({ cyl: [cu, cv, r, z0, z1].map(round), c, ...extra });

/** A rectangle on a face (front, back, left, right): [along0, z0, along1, z1]. */
export const faceRect = (face, a0, z0, a1, z1, c) => ({ type: 'faceRect', face, rect: [a0, z0, a1, z1].map(round), c });

/** A line on a face. */
export const faceLine = (face, from, to, c, w = 1) => ({ type: 'faceLine', face, from: from.map(round), to: to.map(round), c, w });

/** Lettering on a face, centred on (along, z). */
export const faceText = (face, along, z, text, size, c, spacing = 6) => ({ type: 'faceText', face, at: [round(along), round(z)], text, size, c, spacing });

/** A rectangle on top of a part. */
export const topRect = (u0, v0, u1, v1, z, c) => ({ type: 'topRect', rect: [u0, v0, u1, v1].map(round), z: round(z), c });

/** A recipe. */
export const recipe = (name, tiles, parts, extra = {}) => ({ name, tiles, solid: true, ...extra, parts });

/** Round to millimetres, so files stay small and stable. */
export function round(n) { return Math.round(n * 1000) / 1000; }

/** Product colours for stocked shelves. */
export const STOCK = ['#c0392b', '#e0a526', '#3f7f4a', '#2f6f9f', '#e8e2cc', '#8b5a2b', '#d2691e', '#6a4c93', '#b8c4cc', '#d9d2a0'];
