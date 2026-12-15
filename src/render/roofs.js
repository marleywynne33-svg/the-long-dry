/**
 * Corrugated iron roofs: hip, gable and skillion. Each roof is one drawable whose picture is
 * baked by the sprite bank (drawn as vectors when it would be too large to bake).
 * Planes are shaded by their slope; corrugations run down the fall line.
 */
import { planeShade } from './shapes.js';
import { shade } from './color.js';

const HW = 32, HH = 16, ZP = 32;

function P(ctx, p, first) {
  const u = (p[0] - p[1]) * HW, v = (p[0] + p[1]) * HH - p[2] * ZP;
  if (first) ctx.moveTo(u, v); else ctx.lineTo(u, v);
}

function polyPath(ctx, pts) {
  ctx.beginPath();
  pts.forEach((p, i) => P(ctx, p, i === 0));
  ctx.closePath();
}

function normalOf(pts) {
  const [a, b, c] = pts;
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
  return [nx, ny, nz];
}

/**
 * Planes of a roof in world metres: { planes: [[x,y,z]...][], ridges: [[a,b]...], eaves: [[a,b]...], box }.
 * @param {any} r roof record (rect already in world coordinates)
 * @returns {{planes: number[][][], ridges: number[][][], eaves: number[][][], gables: number[][][], box: number[]}}
 */
export function roofGeometry(r) {
  const [x0, y0, w, h] = r.rect;
  const o = r.overhang || 0;
  const ex0 = x0 - o, ey0 = y0 - o, ex1 = x0 + w + o, ey1 = y0 + h + o;
  const planes = [], ridges = [], eaves = [], gables = [];
  let top;
  if (r.kind === 'hip') {
    const e = r.eave; top = e + r.rise;
    const alongX = ex1 - ex0 >= ey1 - ey0;
    const inset = (alongX ? ey1 - ey0 : ex1 - ex0) / 2;
    const cy = (ey0 + ey1) / 2, cx = (ex0 + ex1) / 2;
    if (alongX) {
      const a = [ex0 + inset, cy, top], b = [ex1 - inset, cy, top];
      planes.push([[ex0, ey0, e], [ex1, ey0, e], b, a], [[ex1, ey1, e], [ex0, ey1, e], a, b], [[ex0, ey1, e], [ex0, ey0, e], a], [[ex1, ey0, e], [ex1, ey1, e], b]);
      ridges.push([a, b], [[ex0, ey0, e], a], [[ex0, ey1, e], a], [[ex1, ey0, e], b], [[ex1, ey1, e], b]);
    } else {
      const a = [cx, ey0 + inset, top], b = [cx, ey1 - inset, top];
      planes.push([[ex0, ey1, e], [ex0, ey0, e], a, b], [[ex1, ey0, e], [ex1, ey1, e], b, a], [[ex0, ey0, e], [ex1, ey0, e], a], [[ex1, ey1, e], [ex0, ey1, e], b]);
      ridges.push([a, b], [[ex0, ey0, e], a], [[ex1, ey0, e], a], [[ex0, ey1, e], b], [[ex1, ey1, e], b]);
    }
    eaves.push([[ex0, ey1, e], [ex1, ey1, e]], [[ex1, ey0, e], [ex1, ey1, e]]);
  } else if (r.kind === 'gable') {
    const e = r.eave; top = e + r.rise;
    if (r.axis === 'y') {
      const cx = (ex0 + ex1) / 2;
      gables.push([[ex0 + o, ey1 - o, e], [ex1 - o, ey1 - o, e], [cx, ey1 - o, top]]);
      planes.push([[ex0, ey1, e], [ex0, ey0, e], [cx, ey0, top], [cx, ey1, top]], [[ex1, ey0, e], [ex1, ey1, e], [cx, ey1, top], [cx, ey0, top]]);
      ridges.push([[cx, ey0, top], [cx, ey1, top]]);
      eaves.push([[ex1, ey0, e], [ex1, ey1, e]]);
    } else {
      const cy = (ey0 + ey1) / 2;
      gables.push([[ex1 - o, ey0 + o, e], [ex1 - o, ey1 - o, e], [ex1 - o, cy, top]]);
      planes.push([[ex0, ey0, e], [ex1, ey0, e], [ex1, cy, top], [ex0, cy, top]], [[ex1, ey1, e], [ex0, ey1, e], [ex0, cy, top], [ex1, cy, top]]);
      ridges.push([[ex0, cy, top], [ex1, cy, top]]);
      eaves.push([[ex0, ey1, e], [ex1, ey1, e]]);
    }
  } else {
    // Skillion: slopes down toward `slope`; no overhang on the high side (it tucks under the main roof).
    const hi = r.high, lo = r.low;
    top = hi;
    const s = r.slope || 'S';
    const q = s === 'S' ? [[ex0, y0, hi], [ex1, y0, hi], [ex1, ey1, lo], [ex0, ey1, lo]]
      : s === 'E' ? [[x0, ey0, hi], [x0, ey1, hi], [ex1, ey1, lo], [ex1, ey0, lo]]
        : s === 'N' ? [[ex0, y0 + h, hi], [ex1, y0 + h, hi], [ex1, ey0, lo], [ex0, ey0, lo]]
          : [[x0 + w, ey0, hi], [x0 + w, ey1, hi], [ex0, ey1, lo], [ex0, ey0, lo]];
    planes.push(q);
    eaves.push([q[2], q[3]]);
  }
  // A skillion's box starts just clear of the wall it leans on, so the two never intersect.
  let box = [ex0, ey0, r.kind === 'skillion' ? r.low : r.eave, ex1, ey1, top];
  if (r.kind === 'skillion') {
    const s = r.slope || 'S', c = 0.08;
    if (s === 'S') box[1] = y0 + c; else if (s === 'N') box[4] = y0 + h - c; else if (s === 'E') box[0] = x0 + c; else box[3] = x0 + w - c;
  }
  return { planes, ridges, eaves, gables, box };
}

/**
 * Draw function for a roof, painting in world px around world origin offset (ax, ay).
 * @param {any} r roof record
 * @param {any} cfg data/render.json roof colours
 * @param {any} wallMat material for gable ends
 * @param {{outline:string, lw:number}} rc
 * @param {number} ax anchor x (world metres)
 * @param {number} ay anchor y
 * @returns {(ctx: CanvasRenderingContext2D) => void}
 */
export function roofDrawFn(r, cfg, wallMat, rc, ax, ay) {
  const g = roofGeometry(r);
  const rel = (p) => [p[0] - ax, p[1] - ay, p[2]];
  const planes = g.planes.map((pl) => pl.map(rel));
  const ridges = g.ridges.map((l) => l.map(rel));
  const eaves = g.eaves.map((l) => l.map(rel));
  const gables = g.gables.map((pl) => pl.map(rel)).filter((pl) => pl.length >= 3);
  const step = cfg.corrugation || 0.2;
  // A roof may have its own colour (data: roofs[].color); its ridge and gutter follow it.
  const iron = r.color || cfg.iron, ridgeCol = r.color ? shade(r.color, 0.2) : cfg.ridge, gutterCol = r.color ? shade(r.color, -0.3) : cfg.gutter;
  return (ctx) => {
    for (const gb of gables) {
      polyPath(ctx, gb);
      ctx.fillStyle = shade(wallMat ? wallMat.color : '#a3acaf', -0.2);
      ctx.fill();
      ctx.strokeStyle = rc.outline; ctx.lineWidth = rc.lw; ctx.stroke();
    }
    for (const pl of planes) {
      const n = normalOf(pl);
      if (n[0] + n[1] + n[2] <= 0) continue;
      const col = shade(iron, planeShade(n[0], n[1], n[2]) + 0.05);
      polyPath(ctx, pl);
      ctx.fillStyle = col;
      ctx.fill();
      // Corrugations: lines down the fall line, clipped to the plane.
      ctx.save();
      polyPath(ctx, pl);
      ctx.clip();
      const horizontal = Math.abs(n[0]) > Math.abs(n[1]);
      let lo = Infinity, hi = -Infinity, zmin = Infinity, zmax = -Infinity, amin = Infinity, amax = -Infinity;
      for (const p of pl) {
        const a = horizontal ? p[1] : p[0];
        const b = horizontal ? p[0] : p[1];
        lo = Math.min(lo, a); hi = Math.max(hi, a);
        amin = Math.min(amin, b); amax = Math.max(amax, b);
        zmin = Math.min(zmin, p[2]); zmax = Math.max(zmax, p[2]);
      }
      for (let k = 0; k < 2; k++) {
        ctx.strokeStyle = k ? shade(col, 0.1) : shade(col, -0.14);
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        for (let a = Math.ceil(lo / step) * step + k * step * 0.5; a < hi; a += step) {
          // A long segment across the plane's span in the fall direction; the clip trims it.
          const p0 = horizontal ? [amin, a, zmin] : [a, amin, zmin], p1 = horizontal ? [amax, a, zmax] : [a, amax, zmax];
          const z0 = n[horizontal ? 0 : 1] > 0 ? zmax : zmin, z1 = n[horizontal ? 0 : 1] > 0 ? zmin : zmax;
          p0[2] = z0; p1[2] = z1;
          P(ctx, p0, true); P(ctx, p1, false);
        }
        ctx.stroke();
      }
      ctx.restore();
      polyPath(ctx, pl);
      ctx.strokeStyle = rc.outline; ctx.lineWidth = rc.lw; ctx.stroke();
    }
    ctx.lineCap = 'round';
    for (const [list, col, wdt] of [[eaves, gutterCol, 3.2], [ridges, ridgeCol, 3]]) {
      for (const pass of [0, 1]) {
        ctx.strokeStyle = pass ? col : rc.outline;
        ctx.lineWidth = pass ? wdt : wdt + rc.lw * 1.6;
        ctx.beginPath();
        for (const [a, b] of list) { P(ctx, a, true); P(ctx, b, false); }
        ctx.stroke();
      }
    }
    ctx.lineCap = 'butt';
  };
}
