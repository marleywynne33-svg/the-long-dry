/**
 * Plants and rocks drawn in code: river-red-style gum trees (pale trunk, clumped grey-green
 * canopy), dead trees, saltbush and rocks. Each variant is shaped by a stateless hash,
 * so the same variant always looks the same. Drawn around the base point (0,0,0).
 */
import { hashFloat } from '../core/random.js';
import { shade } from './color.js';

const HW = 32, HH = 16, ZP = 32;

function U(x, y) { return (x - y) * HW; }
function V(x, y, z) { return (x + y) * HH - z * ZP; }

/** Hashed random stream for a variant. */
function stream(seed) {
  let i = 0;
  return () => hashFloat(seed, i++, 0x6a09e667);
}

/**
 * Where a gum tree's leaf clumps sit for a variant: [x, y, z, r] each, metres from the base.
 * @param {number} variant
 * @returns {number[][]}
 */
export function gumClumps(variant) {
  const r = stream(variant * 31 + 7);
  const n = 4 + Math.floor(r() * 3);
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.8;
    const d = i === 0 ? 0.1 : 0.45 + r() * 0.5;
    out.push([Math.cos(a) * d, Math.sin(a) * d, 2.7 + r() * 1.2 + (i === 0 ? 0.5 : 0), 0.42 + r() * 0.2]);
  }
  return out.sort((p, q) => p[0] + p[1] + p[2] - (q[0] + q[1] + q[2]));
}

function taper(ctx, x0, y0, z0, x1, y1, z1, w0, w1) {
  const u0 = U(x0, y0), v0 = V(x0, y0, z0), u1 = U(x1, y1), v1 = V(x1, y1, z1);
  let nx = -(v1 - v0), ny = u1 - u0;
  const l = Math.hypot(nx, ny) || 1;
  nx /= l; ny /= l;
  ctx.beginPath();
  ctx.moveTo(u0 + nx * w0, v0 + ny * w0);
  ctx.lineTo(u1 + nx * w1, v1 + ny * w1);
  ctx.lineTo(u1 - nx * w1, v1 - ny * w1);
  ctx.lineTo(u0 - nx * w0, v0 - ny * w0);
  ctx.closePath();
}

/**
 * Gum tree trunk and limbs (up into the canopy, which is drawn separately).
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} variant
 * @param {any} rc {outline, lw}
 * @returns {void}
 */
export function drawGumTrunk(ctx, variant, rc) {
  const bark = '#e7e2d6', barkDark = '#b9b1a1';
  const clumps = gumClumps(variant);
  const fork = 1.7 + hashFloat(variant, 99, 3) * 0.5;
  const parts = [[0, 0, 0, 0, 0, fork, 5.2, 3.6]];
  for (const [x, y, z] of clumps) parts.push([0, 0, fork - 0.1, x * 0.8, y * 0.8, z - 0.25, 3.2, 1.4]);
  for (const pass of [0, 1, 2]) {
    for (const [x0, y0, z0, x1, y1, z1, w0, w1] of parts) {
      if (pass === 0) {
        taper(ctx, x0, y0, z0, x1, y1, z1, w0 + rc.lw, w1 + rc.lw);
        ctx.fillStyle = rc.outline; ctx.fill();
      } else if (pass === 1) {
        taper(ctx, x0, y0, z0, x1, y1, z1, w0, w1);
        ctx.fillStyle = bark; ctx.fill();
      } else {
        taper(ctx, x0, y0, z0, x1, y1, z1, w0 * 0.45, w1 * 0.45);
        ctx.save(); ctx.translate(w0 * 0.5, 0); ctx.fillStyle = barkDark; ctx.globalAlpha *= 0.7; ctx.fill(); ctx.restore();
      }
    }
  }
}

/**
 * Gum tree canopy: clumps of small leaf blobs, dark underneath, lit on the upper left.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} variant
 * @param {any} rc
 * @returns {void}
 */
export function drawGumCanopy(ctx, variant, rc) {
  const leaf = '#73845c';
  const clumps = gumClumps(variant);
  const tones = [[rc.outline, 1.25, 0, 0], [shade(leaf, -0.3), 1.0, 0.04, 0.04], [leaf, 0.85, -0.02, -0.06], [shade(leaf, 0.22), 0.5, -0.14, -0.2]];
  for (const [cx, cy, cz, r] of clumps) {
    const r0 = stream(Math.round((cx + 3) * 100) * 7 + Math.round((cy + 3) * 100) * 13 + variant);
    const blobs = [];
    for (let i = 0; i < 26; i++) {
      const a = r0() * Math.PI * 2, d = Math.sqrt(r0()) * r;
      blobs.push([Math.cos(a) * d * 1.15, Math.sin(a) * d * 0.62, 3.2 + r0() * 3.8, 2.1 + r0() * 2.2, r0() * Math.PI]);
    }
    const u = U(cx, cy), v = V(cx, cy, cz);
    for (const [col, k, ox, oy] of tones) {
      ctx.fillStyle = col;
      ctx.beginPath();
      for (const [bx, by, rx, ry, rot] of blobs) {
        const px = u + bx * HW * 1.5 + ox * r * HW * 1.5, py = v + by * HW * 1.5 + oy * r * HW * 1.5;
        const grow = col === rc.outline ? rc.lw * 1.2 : 0;
        if (k < 0.6 && by > 0) continue;
        ctx.moveTo(px + rx * k + grow, py);
        ctx.ellipse(px, py, rx * k + grow, ry * k + grow, rot, 0, Math.PI * 2);
      }
      ctx.fill();
    }
  }
}

/**
 * Dead tree: grey trunk with bare forked limbs.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} variant
 * @param {any} rc
 * @returns {void}
 */
export function drawDeadTree(ctx, variant, rc) {
  const r = stream(variant * 17 + 3);
  const limbs = [[0, 0, 0, 0.05, 0.05, 2.1, 4.2, 2.6]];
  const n = 3 + Math.floor(r() * 2);
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, d = 0.5 + r() * 0.6, z0 = 1.2 + r() * 0.9, z1 = z0 + 0.9 + r() * 1.1;
    limbs.push([0.04, 0.04, z0, Math.cos(a) * d, Math.sin(a) * d, z1, 2.2, 0.8]);
    limbs.push([Math.cos(a) * d * 0.7, Math.sin(a) * d * 0.7, z0 + (z1 - z0) * 0.7, Math.cos(a + 0.7) * d * 1.3, Math.sin(a + 0.7) * d * 1.3, z1 + 0.3, 1.0, 0.5]);
  }
  for (const pass of [0, 1]) {
    for (const [x0, y0, z0, x1, y1, z1, w0, w1] of limbs) {
      taper(ctx, x0, y0, z0, x1, y1, z1, w0 + (pass ? 0 : rc.lw), w1 + (pass ? 0 : rc.lw));
      ctx.fillStyle = pass ? '#9c968c' : rc.outline;
      ctx.fill();
    }
  }
}

/**
 * Saltbush: a low, rounded grey-green shrub.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} variant
 * @param {any} rc
 * @returns {void}
 */
export function drawSaltbush(ctx, variant, rc) {
  const r = stream(variant * 13 + 5);
  const base = ['#8b9877', '#7f8f6e', '#94a07f', '#87906f'][variant % 4];
  const blobs = [];
  for (let i = 0; i < 16; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.34;
    blobs.push([Math.cos(a) * d, Math.sin(a) * d, 0.18 + r() * 0.42, 3.5 + r() * 3]);
  }
  blobs.sort((p, q) => p[0] + p[1] + p[2] - (q[0] + q[1] + q[2]));
  for (const [col, k, oy] of [[rc.outline, 1, 0], [shade(base, -0.25), 0.88, 0.6], [base, 0.7, -0.4], [shade(base, 0.18), 0.35, -1.6]]) {
    ctx.fillStyle = col;
    ctx.beginPath();
    for (const [x, y, z, s] of blobs) {
      const rr = s * k + (col === rc.outline ? rc.lw : 0);
      ctx.moveTo(U(x, y) + rr, V(x, y, z) + oy);
      ctx.arc(U(x, y), V(x, y, z) + oy, rr, 0, Math.PI * 2);
    }
    ctx.fill();
  }
}

/**
 * Rock: an irregular lump with a lit top and dark right side.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} variant
 * @param {any} rc
 * @returns {void}
 */
export function drawRock(ctx, variant, rc) {
  const r = stream(variant * 7 + 11);
  const col = ['#8f8170', '#a08a6e', '#7d7468'][variant % 3];
  const rx = 12 + r() * 4, ry = 8 + r() * 2.5, cy = -ry * 0.55;
  const n = 9, pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, k = 0.82 + r() * 0.3;
    // Flatter underneath, so the lump sits on the ground.
    pts.push([Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k * (Math.sin(a) > 0 ? 0.75 : 1)]);
  }
  const outline = () => { ctx.beginPath(); pts.forEach(([u, v], i) => (i ? ctx.lineTo(u, v) : ctx.moveTo(u, v))); ctx.closePath(); };
  outline();
  ctx.fillStyle = col; ctx.fill();
  ctx.save();
  outline(); ctx.clip();
  ctx.fillStyle = shade(col, -0.28);
  ctx.beginPath(); ctx.ellipse(rx * 0.55, cy + ry * 0.45, rx * 0.9, ry * 0.8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = shade(col, 0.2);
  ctx.beginPath(); ctx.ellipse(-rx * 0.25, cy - ry * 0.35, rx * 0.55, ry * 0.45, -0.2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  outline();
  ctx.strokeStyle = rc.outline; ctx.lineWidth = rc.lw * 0.9; ctx.stroke();
}
