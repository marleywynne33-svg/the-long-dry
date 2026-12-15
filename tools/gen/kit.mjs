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

import { readFileSync, writeFileSync } from 'node:fs';
const FURN_PATH = new URL('../../data/furniture.json', import.meta.url);
let FURN = JSON.parse(readFileSync(FURN_PATH, 'utf8')).types;
/** Read the furniture file again (another generator step may have changed it since this module loaded). */
function reloadFurn() { FURN = { ...JSON.parse(readFileSync(FURN_PATH, 'utf8')).types, ...pending }; }
const pending = {};

/** Add a recipe made while generating (a sign): usable at once, written to data/furniture.json by flushRecipes. */
export function registerRecipe(id, rec) { FURN[id] = rec; pending[id] = rec; }

/** Write the registered recipes into data/furniture.json (replacing earlier copies of the same id). */
export function flushRecipes() {
  const file = JSON.parse(readFileSync(FURN_PATH, 'utf8'));
  for (const [k, v] of Object.entries(pending)) file.types[k] = v;
  writeFileSync(FURN_PATH, JSON.stringify(file, null, 1) + '\n');
  return Object.keys(pending).length;
}

/**
 * A sign board on two posts along the front of an awning: lettering on the south face (the one the
 * camera sees), whichever side of the street the building is on.
 */
export function sign(id, text, len, bg, fg, size = 0.55) {
  // A board 0.95 m tall high on two posts, clear of the building's own roof, with the awning's front edge below it.
  // The _s variant stands on the south edge of its tile (for buildings on the north side of a street).
  const z0 = 3.05, z1 = 4.0, post = (x0, y0, x1, y1) => box(x0, y0, 0, x1, y1, z0, '#4a4a4a');
  registerRecipe('sign_' + id + '_s', recipe('Sign', [len, 1], [box(0.05, 0.9, z0, len - 0.05, 0.98, z1, bg, [faceText('front', len / 2, (z0 + z1) / 2, text, size, fg, 8)]), post(0.06, 0.89, 0.16, 0.97), post(len - 0.16, 0.89, len - 0.06, 0.97)], { solid: false, fadeTo: 0.7 }));
  registerRecipe('sign_' + id, recipe('Sign', [len, 1], [box(0.05, 0.02, z0, len - 0.05, 0.1, z1, bg, [faceText('front', len / 2, (z0 + z1) / 2, text, size, fg, 8)]), post(0.06, 0.03, 0.16, 0.11), post(len - 0.16, 0.03, len - 0.06, 0.11)], { solid: false, fadeTo: 0.7 }));
  return 'sign_' + id;
}

/** The footprint [w, d] of a recipe when turned to a facing. */
export function footprint(type, face = 'S') {
  if (!FURN[type]) reloadFurn();
  const def = FURN[type];
  if (!def) throw new Error('Unknown furniture "' + type + '"');
  const [w, d] = def.tiles;
  return face === 'E' || face === 'W' ? [d, w] : [w, d];
}

/**
 * A building template under construction. Coordinates are tiles inside the building (x east, y south).
 * Furniture is placed by its footprint's minimum corner and checked against everything already placed,
 * so a mistake is an error here, not a puzzle in the game.
 */
export class Tpl {
  /**
   * @param {string} id
   * @param {string} name
   * @param {number} w
   * @param {number} h
   * @param {{ext:string, int?:string, power?:boolean}} o
   */
  constructor(id, name, w, h, o) {
    this.t = { id, name, _about: 'Generated by tools/gen (edit freely; the JSON is what the game reads). Local tile coordinates; rects are [x, y, width, depth].', size: [w, h], exteriorWall: o.ext, interiorWall: o.int || 'plaster_tall', power: o.power !== false, rooms: [], openings: [], fences: [], props: [], furniture: [], optional: [], roofs: [] };
    this.w = w; this.h = h;
    this.occ = new Map();
  }

  /** Add a room. rects: [[x, y, w, d], ...]. */
  room(id, name, type, floor, rects, o = {}) {
    this.t.rooms.push({ id, name, type, floor, rects, ...(o.outdoor ? { outdoor: true } : {}) });
    return this;
  }

  /** A door in the wall on an edge: edge N at [x, y] is the north side of tile (x, y); W its west side. */
  door(edge, x, y, name, o = {}) {
    this.t.openings.push({ edge, at: [x, y], kind: 'door', hinge: o.hinge || 'start', name, ...(o.locked ? { locked: true } : {}) });
    return this;
  }

  /** A doorless gap in a wall. */
  opening(edge, x, y) { this.t.openings.push({ edge, at: [x, y], kind: 'opening' }); return this; }

  /** A run of windows: n of them along the wall from (x, y), stepping east for N edges, south for W edges. */
  windows(edge, x, y, n, skip = []) {
    for (let i = 0; i < n; i++) {
      if (skip.includes(i)) continue;
      this.t.openings.push({ edge, at: edge === 'N' ? [x + i, y] : [x, y + i], kind: 'window' });
    }
    return this;
  }

  /** Mark tiles occupied (and fail if they already are). */
  claim(x0, y0, w, d, what) {
    for (let y = y0; y < y0 + d; y++) {
      for (let x = x0; x < x0 + w; x++) {
        if (x < 0 || y < 0 || x >= this.w || y >= this.h) throw new Error(this.t.id + ': ' + what + ' at ' + x + ',' + y + ' is outside the building');
        const k = y * this.w + x;
        if (this.occ.has(k)) throw new Error(this.t.id + ': ' + what + ' overlaps ' + this.occ.get(k) + ' at ' + x + ',' + y);
        this.occ.set(k, what);
      }
    }
  }

  /** Place a piece of furniture (solid ones claim their tiles). */
  furn(type, x, y, face = 'S', o = {}) {
    const [fw, fd] = footprint(type, face);
    const def = FURN[type];
    if (def.solid !== false && !o.free) this.claim(x, y, fw, fd, type);
    this.t.furniture.push({ type, at: [x, y], ...(Array.isArray(face) ? { face } : face !== 'S' ? { face } : {}) });
    return this;
  }

  /** n pieces in a row, stepping (dx, dy) tiles each. */
  row(type, x, y, n, dx, dy, face = 'S') {
    for (let i = 0; i < n; i++) this.furn(type, x + i * dx, y + i * dy, face);
    return this;
  }

  /** Reserve tiles for walking (doorways, aisles) so nothing is placed on them. Free to walk, not drawn. */
  keep(x, y, w, d) { this.claim(x, y, w, d, 'a clear way'); return this; }

  /** A piece that turns up only sometimes (seeded). Not claimed: put it on tiles that are free anyway. */
  maybe(type, x, y, chance, face = 'S') { this.t.optional.push({ type, at: [x, y], chance, ...(face !== 'S' ? { face } : {}) }); return this; }

  /** A prop (a post, a tree) at a point in the building. */
  prop(type, x, y) { this.t.props.push({ type, at: [x, y] }); return this; }

  /** A roof. */
  roof(r) { this.t.roofs.push(r); return this; }

  /** The template object. */
  json() { return this.t; }
}

// ---- Automatic doors, windows and furnishing (used by the house plans and some shops) -----------

Tpl.prototype.tileRoom = function tileRoom(x, y) {
  if (!this._grid) {
    this._grid = new Map();
    for (const r of this.t.rooms) for (const [rx, ry, rw, rd] of r.rects) for (let j = ry; j < ry + rd; j++) for (let i = rx; i < rx + rw; i++) this._grid.set(j * this.w + i, r.id);
  }
  if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
  return this._grid.get(y * this.w + x) || null;
};

/** Is a room outdoors (a verandah, an awning)? */
Tpl.prototype.isOutdoor = function isOutdoor(id) { const r = this.t.rooms.find((q) => q.id === id); return !r || !!r.outdoor; };

/** A door between two rooms that share a wall: at the middle of the shared stretch. */
Tpl.prototype.connect = function connect(a, b, name, o = {}) {
  const ra = this.t.rooms.find((r) => r.id === a), cands = [];
  for (const [rx, ry, rw, rd] of ra.rects) {
    for (let y = ry; y < ry + rd; y++) {
      for (let x = rx; x < rx + rw; x++) {
        if (this.tileRoom(x + 1, y) === b) cands.push({ edge: 'W', at: [x + 1, y] });
        if (this.tileRoom(x - 1, y) === b) cands.push({ edge: 'W', at: [x, y] });
        if (this.tileRoom(x, y + 1) === b) cands.push({ edge: 'N', at: [x, y + 1] });
        if (this.tileRoom(x, y - 1) === b) cands.push({ edge: 'N', at: [x, y] });
      }
    }
  }
  if (!cands.length) throw new Error(this.t.id + ': rooms ' + a + ' and ' + b + ' share no wall');
  const c = cands[Math.floor((cands.length - 1) / 2) + (o.shift || 0)] || cands[0];
  return this.door(c.edge, c.at[0], c.at[1], name, o);
};

/** Windows along a room's exterior walls (onto outside, or onto a verandah), every `every` tiles, away from doors. */
Tpl.prototype.autoWindows = function autoWindows(id, o = {}) {
  const every = o.every || 2, side = o.sides || 'NSEW';
  const r = this.t.rooms.find((q) => q.id === id);
  const taken = new Set(this.t.openings.map((q) => q.edge + q.at[0] + ',' + q.at[1]));
  const near = (edge, x, y) => [-1, 0, 1].some((d) => taken.has(edge + (edge === 'N' ? (x + d) + ',' + y : x + ',' + (y + d))));
  let count = 0;
  const outsideOf = (x, y) => { const q = this.tileRoom(x, y); return q === null || this.isOutdoor(q); };
  for (const [rx, ry, rw, rd] of r.rects) {
    for (let y = ry; y < ry + rd; y++) {
      for (let x = rx; x < rx + rw; x++) {
        for (const [dx, dy, edge, ex, ey, dir] of [[0, -1, 'N', x, y, 'N'], [0, 1, 'N', x, y + 1, 'S'], [-1, 0, 'W', x, y, 'W'], [1, 0, 'W', x + 1, y, 'E']]) {
          if (!side.includes(dir) || this.tileRoom(x + dx, y + dy) === id || !outsideOf(x + dx, y + dy)) continue;
          const along = edge === 'N' ? x : y;
          if (along % every !== (o.offset || 0) % every || near(edge, ex, ey)) continue;
          // not at a corner tile of the room (keeps the corners solid)
          const first = edge === 'N' ? x === rx : y === ry, last = edge === 'N' ? x === rx + rw - 1 : y === ry + rd - 1;
          if (first || last) continue;
          this.t.openings.push({ edge, at: [ex, ey], kind: 'window' });
          taken.add(edge + ex + ',' + ey);
          count++;
        }
      }
    }
  }
  return count;
};

/** Keep two tiles clear on each side of every door, so nothing gets placed in a doorway. */
Tpl.prototype.keepDoors = function keepDoors() {
  for (const o of this.t.openings) {
    if (o.kind !== 'door') continue;
    const [x, y] = o.at;
    const tiles = o.edge === 'N' ? [[x, y - 2], [x, y - 1], [x, y], [x, y + 1]] : [[x - 2, y], [x - 1, y], [x, y], [x + 1, y]];
    for (const [tx, ty] of tiles) if (this.canClaim(tx, ty, 1, 1)) this.claim(tx, ty, 1, 1, 'a doorway');
  }
  return this;
};

/** Can this footprint be claimed (inside the building and free)? */
Tpl.prototype.canClaim = function canClaim(x0, y0, w, d) {
  for (let y = y0; y < y0 + d; y++) for (let x = x0; x < x0 + w; x++) if (x < 0 || y < 0 || x >= this.w || y >= this.h || this.occ.has(y * this.w + x)) return false;
  return true;
};

const AWAY = { N: 'S', S: 'N', W: 'E', E: 'W', C: 'S' };

/**
 * Fill a room: items are {type, wall: 'N'|'S'|'E'|'W'|'C', n, face}, placed in order at the first spot along that
 * wall (or nearest the middle for C) where the footprint is inside the room, free, and not in a doorway.
 * Wall pieces face away from their wall. Returns how many pieces went in; a short count is a warning.
 */
Tpl.prototype.furnishRoom = function furnishRoom(id, items) {
  const r = this.t.rooms.find((q) => q.id === id);
  const inRoom = (x, y, w, d) => { for (let j = y; j < y + d; j++) for (let i = x; i < x + w; i++) if (this.tileRoom(i, j) !== id) return false; return true; };
  let placed = 0, wanted = 0;
  /** Try one type against one wall; place it at the first free spot and say whether it went in. */
  const tryPlace = (it, type, wall) => {
    const face = it.face || AWAY[wall];
    const [fw, fd] = footprint(type, Array.isArray(face) ? face[0] : face);
    const cands = [];
    for (const [rx, ry, rw, rd] of r.rects) {
      const mx = rx + rw / 2, my = ry + rd / 2;
      for (let y = ry; y <= ry + rd - fd; y++) {
        for (let x = rx; x <= rx + rw - fw; x++) {
          if (wall === 'N' && y !== ry) continue;
          if (wall === 'S' && y !== ry + rd - fd) continue;
          if (wall === 'W' && x !== rx) continue;
          if (wall === 'E' && x !== rx + rw - fw) continue;
          const score = wall === 'C' ? Math.hypot(x + fw / 2 - mx, y + fd / 2 - my) : (wall === 'N' || wall === 'S' ? x : y) * (it.reverse ? -1 : 1);
          cands.push([score, x, y]);
        }
      }
    }
    cands.sort((a, b) => a[0] - b[0] || a[2] - b[2] || a[1] - b[1]);
    const hit = cands.find(([, x, y]) => inRoom(x, y, fw, fd) && this.canClaim(x, y, fw, fd));
    if (!hit) return false;
    this.furn(type, hit[1], hit[2], face);
    return true;
  };
  // An item may list `walls` to try in turn and `alt` types to fall back on (a single bed where a double will not fit),
  // so the things a room must have (a fridge, a stove, a bed, a bath) are not lost to a tight layout.
  for (const it of items) {
    for (let k = 0; k < (it.n || 1); k++) {
      wanted++;
      const walls = it.walls || [it.wall || 'C'];
      let done = false;
      for (const type of [it.type, ...(it.alt || [])]) { for (const wall of walls) { if (tryPlace(it, type, wall)) { done = true; break; } } if (done) break; }
      if (done) placed++;
    }
  }
  if (placed < wanted) (this.warnings = this.warnings || []).push(id + ': placed ' + placed + ' of ' + wanted);
  return placed;
};
