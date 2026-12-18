/**
 * Drawing upper floors (Milestone 6B). Everything upstairs is drawn like its ground-floor twin, a storey higher (liftDrawable), so
 * a wall or wardrobe upstairs shares its picture with one like it downstairs. The upper floor itself is a slab of floorboards,
 * carpet and tiles, cut into rectangles round each stairwell so the stairs show through the hole. A flight of stairs is seven solid
 * treads, each a box from the ground to its top, so people standing on them sort correctly from every side.
 */
import { makeDrawable } from './drawable.js';
import { isoU, isoV } from './iso.js';
import { tileTone, tileShape, tileDetail } from './terrain.js';
import { facePath, strokeBox } from './shapes.js';
import { shade } from './color.js';
import { stairPoint } from '../world/stairs.js';
import { drawSprite } from './scene.js';
import { setBox } from './drawable.js';
import { drawItemOnGround, drawWeaponOnGround } from './effects.js';

const ZP = 32;

/**
 * Raise a drawable by h metres: its sort box, its picture and its screen rectangle.
 * @param {any} d
 * @param {number} h
 * @returns {void}
 */
export function liftDrawable(d, h) {
  d.lift = h;
  d.box[2] += h; d.box[5] += h;
  if (d.v !== undefined) d.v -= h * ZP;
  d.rect[1] -= h * ZP; d.rect[3] -= h * ZP;
}

/**
 * The upper floor of a building as rectangles of floor (whole tiles, never over a stairwell), merged along rows then down.
 * @param {any} w
 * @param {any} b building
 * @returns {number[][]} [x0, y0, x1, y1]
 */
export function slabPieces(w, b) {
  const L = w.levels[1], W = w.width, out = [];
  if (!L) return out;
  const has = (x, y) => L.room[y * W + x] >= 0 && w.rooms[L.room[y * W + x]].building === b.index && !(L.hole && L.hole[y * W + x]);
  const used = new Uint8Array(b.w * b.h);
  for (let y = b.y; y < b.y + b.h; y++) {
    for (let x = b.x; x < b.x + b.w; x++) {
      if (used[(y - b.y) * b.w + (x - b.x)] || !has(x, y)) continue;
      let x1 = x;
      while (x1 < b.x + b.w && has(x1, y) && !used[(y - b.y) * b.w + (x1 - b.x)]) x1++;
      let y1 = y + 1;
      const rowOk = (yy) => { for (let xx = x; xx < x1; xx++) if (!has(xx, yy) || used[(yy - b.y) * b.w + (xx - b.x)]) return false; return true; };
      while (y1 < b.y + b.h && rowOk(y1)) y1++;
      for (let yy = y; yy < y1; yy++) for (let xx = x; xx < x1; xx++) used[(yy - b.y) * b.w + (xx - b.x)] = 1;
      out.push([x, y, x1, y1]);
    }
  }
  return out;
}

/** Paint one slab piece (drawn as if on the ground; the drawable is lifted). */
function paintSlab(g, w, piece, rc) {
  const L = w.levels[1], types = w.terrainTypes, seed = w.seed ^ 0x2f1;
  const [x0, y0, x1, y1] = piece;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const t = types[L.terrain[y * w.width + x]], tone = tileTone(t, x, y, seed);
      g.fillStyle = tone; g.strokeStyle = tone; g.lineWidth = 0.6;
      g.beginPath(); tileShape(g, x, y, 0, seed); g.fill(); g.stroke();
    }
  }
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const t = types[L.terrain[y * w.width + x]];
      if (t.detail && t.detail !== 'none') tileDetail(g, t, x, y, tileTone(t, x, y, seed), seed);
    }
  }
  // The floor's edge, where it meets a wall or a stairwell: a faint line.
  g.strokeStyle = shade('#3a2e22', 0); g.globalAlpha = 0.35; g.lineWidth = rc.lw;
  g.beginPath();
  g.moveTo((x0 - y0) * 32, (x0 + y0) * 16); g.lineTo((x1 - y0) * 32, (x1 + y0) * 16); g.lineTo((x1 - y1) * 32, (x1 + y1) * 16); g.lineTo((x0 - y1) * 32, (x0 + y1) * 16); g.closePath();
  g.stroke(); g.globalAlpha = 1;
}

/** One tread of a flight: a solid box from the ground to its top, timber on top and on its faces. */
function treadDraw(b, k, rc) {
  return (g) => {
    const wood = '#8a6440', top = shade(wood, 0.18), side = shade(wood, -0.18), front = shade(wood, -0.05);
    g.fillStyle = front; facePath(g, b[0], b[1], b[2], b[3], b[4], b[5], 'py'); g.fill();
    g.fillStyle = side; facePath(g, b[0], b[1], b[2], b[3], b[4], b[5], 'px'); g.fill();
    g.fillStyle = top; facePath(g, b[0], b[1], b[2], b[3], b[4], b[5], 'top'); g.fill();
    // The tread's nosing: a darker strip along its top front edge.
    g.fillStyle = shade(wood, -0.3);
    g.globalAlpha = 0.5; facePath(g, b[0], b[1], b[5] - 0.04, b[3], b[4], b[5], 'py'); g.fill(); facePath(g, b[0], b[1], b[5] - 0.04, b[3], b[4], b[5], 'px'); g.fill(); g.globalAlpha = 1;
    strokeBox(g, b[0], b[1], b[2], b[3], b[4], b[5], rc.outline, rc.lw * 0.8);
    void k;
  };
}

/**
 * Add the drawables for every upper floor: its slab pieces, and each flight of stairs as seven treads.
 * @param {any} w world
 * @param {import('./sprites.js').SpriteBank} sprites
 * @param {any} rc
 * @param {any[]} drawables
 * @returns {void}
 */
export function addUpperFloors(w, sprites, rc, drawables) {
  const S = w.storey || 2.7;
  for (const b of w.buildings) {
    if (b.storeys !== 2) continue;
    slabPieces(w, b).forEach((p, i) => {
      const rec = sprites.register('slab:' + b.id + ':' + i, (g) => paintSlab(g, w, p, rc));
      const u = isoU(0, 0), v = isoV(0, 0, 0);
      // A piece of floor in front of you while you climb fades like a wall, so you are never hidden in the stairwell.
      const d = makeDrawable('slab', [p[0], p[1], 0, p[2], p[3], 0], drawSprite, { rec, u, v, building: b.index, level: 1, twoStorey: true, occluder: true, pad: 2 });
      const bb = sprites.bounds(rec);
      d.rect[0] = u + bb[0]; d.rect[1] = v + bb[1]; d.rect[2] = u + bb[2]; d.rect[3] = v + bb[3];
      liftDrawable(d, S);
      drawables.push(d);
    });
  }
  for (const s of w.stairs || []) {
    for (let k = 1; k <= s.treads; k++) {
      const a0 = ((k - 1) * s.len) / s.treads, a1 = (k * s.len) / s.treads;
      const p = stairPoint(s, a0, -s.half), q = stairPoint(s, a1, s.half);
      const b = [Math.min(p.x, q.x), Math.min(p.y, q.y), 0, Math.max(p.x, q.x), Math.max(p.y, q.y), (k * s.storey) / s.treads];
      const rec = sprites.register('stair:' + s.id + ':' + k, treadDraw(b, k, rc));
      const u = isoU(0, 0), v = isoV(0, 0, 0);
      const d = makeDrawable('stair', b, drawSprite, { rec, u, v, building: s.building, level: 0, twoStorey: true, occluder: true, stair: s.id, pad: 2 });
      const bb = sprites.bounds(rec);
      d.rect[0] = u + bb[0]; d.rect[1] = v + bb[1]; d.rect[2] = u + bb[2]; d.rect[3] = v + bb[3];
      drawables.push(d);
    }
  }
}

/** Draw a thing lying on the upper floor (or the shadow under someone up there), a storey up. */
function drawUpstairs(ctx, d, rc) {
  if (d.shadowOf) {
    const r = d.renderer, cam = r.camera;
    r.shadow(ctx, cam, d.sx, d.sy, d.sa, d.lift);
    ctx.setTransform(cam.scale, 0, 0, cam.scale, cam.tx, cam.ty);
    return;
  }
  ctx.save();
  ctx.translate(0, -d.lift * ZP);
  const it = d.it, sim = d.sim;
  if (d.weapon) drawWeaponOnGround(ctx, it, d.weapon, rc); else drawItemOnGround(ctx, sim, it, rc);
  if (sim.focus && sim.focus.item === it) {
    ctx.strokeStyle = 'rgba(255, 236, 170, 0.8)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse((it.x - it.y) * 32, (it.x + it.y) * 16, 22, 11, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

/**
 * Drawables for this frame of what lies on an upper floor and of the shadows under people up there: they must be sorted with the
 * upper floor (above its boards, under its furniture and people), not painted on the ground first as ground things are.
 * @param {any} r renderer
 * @param {any} sim
 * @param {any} rc
 * @param {Float64Array|number[]} view
 * @returns {any[]}
 */
export function upperItemDrawables(r, sim, rc, view) {
  const pool = r.upPool || (r.upPool = []), w = sim.world, S = w.storey || 2.7, W = sim.data.files.combat.weapons, L1 = w.levels[1];
  let n = 0;
  const take = (x, y, b) => {
    let d = pool[n];
    if (!d) { d = makeDrawable('item', [0, 0, 0, 1, 1, 1], drawUpstairs, { pad: 0, level: 1, twoStorey: true }); pool[n] = d; }
    n++;
    d.building = b; d.lift = S; d.shadowOf = null; d.renderer = r;
    const u = (x - y) * 32, v = (x + y) * 16 - S * ZP;
    d.rect[0] = u - 34; d.rect[1] = v - 30; d.rect[2] = u + 34; d.rect[3] = v + 18;
    return d;
  };
  const buildingAt = (x, y) => { const tx = Math.floor(x), ty = Math.floor(y); const ri = tx >= 0 && ty >= 0 && tx < w.width && ty < w.height ? L1.room[ty * w.width + tx] : -1; return ri >= 0 ? w.rooms[ri].building : -1; };
  for (const c of sim.floor.values()) {
    if (!c.z || !c.items.length) continue;
    const u = (c.x - c.y) * 32, v = (c.x + c.y) * 16 - S * ZP;
    if (u < view[0] - 60 || u > view[2] + 60 || v < view[1] - 60 || v > view[3] + 60) continue;
    const b = buildingAt(c.x, c.y);
    for (const it of c.items) {
      const d = take(it.x, it.y, b);
      d.it = it; d.sim = sim; d.weapon = it.type ? W[it.type] : null;
      setBox(d, it.x - 0.3, it.y - 0.3, S, it.x + 0.3, it.y + 0.3, S + 0.05);
    }
  }
  // Shadows under people standing on an upper floor.
  const people = [[r.pv, 1, sim.player.r]];
  for (const zd of r.zombieDrawables.values()) if (zd.vis > 0.02 && zd.view.action !== 'dead' && zd.view.action !== 'down') people.push([zd.view, zd.vis, 0.3]);
  for (const [v, a] of people) {
    if (!v || (v.h || 0) < S - 0.05 || v.action === 'sleep') continue;
    const d = take(v.x, v.y, buildingAt(v.x, v.y));
    d.shadowOf = v; d.sx = v.x; d.sy = v.y; d.sa = a; d.lift = v.h;
    setBox(d, v.x - 0.25, v.y - 0.25, v.h, v.x + 0.25, v.y + 0.25, v.h + 0.005);
  }
  return pool.slice(0, n);
}
