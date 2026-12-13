/**
 * Man-made props drawn in code: rainwater tank, windmill, stock trough, rotary clothes line,
 * woodpile, letterbox, verandah post, steps, road barrier, wheelie bin and rubbish.
 * Each draws around the prop's centre on the ground. `rot` turns rectangular props by 90 degrees.
 */
import { drawBox, drawCylinder } from './shapes.js';
import { shade } from './color.js';
import { hashFloat } from '../core/random.js';

const HW = 32, HH = 16, ZP = 32, SQ2 = Math.SQRT2;

function U(x, y) { return (x - y) * HW; }
function V(x, y, z) { return (x + y) * HH - z * ZP; }

/** Box given as half-sizes around the centre, swapped for rot 1 and 3. */
function rbox(ctx, rot, hx, hy, z0, z1, col, rc, ox = 0, oy = 0) {
  const sw = rot & 1;
  const ax = sw ? hy : hx, ay = sw ? hx : hy, cx = sw ? oy : ox, cy = sw ? ox : oy;
  drawBox(ctx, cx - ax, cy - ay, z0, cx + ax, cy + ay, z1, col, rc.outline, rc.lw * 0.9);
}

function tank(ctx, p, rc) {
  const r = p.def.radius || 1.1, h = p.def.height - 0.15;
  const col = '#a9b1b3';
  drawCylinder(ctx, 0, 0, r, 0, h, col, rc.outline, rc.lw);
  const rx = r * HW * SQ2, ry = r * HH * SQ2;
  ctx.strokeStyle = shade(col, -0.22);
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  for (let z = 0.14; z < h - 0.05; z += 0.14) { ctx.moveTo(-rx, -z * ZP); ctx.ellipse(0, -z * ZP, rx, ry, 0, Math.PI, 0, true); }
  ctx.stroke();
  // Shallow cone lid and inlet strainer.
  ctx.fillStyle = shade(col, 0.16);
  ctx.beginPath();
  ctx.ellipse(0, -h * ZP, rx * 0.98, ry * 0.98, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = shade(col, -0.05);
  ctx.beginPath(); ctx.ellipse(0, -(h + 0.12) * ZP, rx * 0.22, ry * 0.22, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = rc.outline; ctx.lineWidth = rc.lw * 0.7; ctx.stroke();
  ctx.fillStyle = '#6b7476';
  ctx.beginPath(); ctx.ellipse(0, -(h + 0.12) * ZP, rx * 0.12, ry * 0.12, 0, 0, Math.PI * 2); ctx.fill();
  // Tap near the base on the visible side.
  drawBox(ctx, r * 0.68, r * 0.68, 0.25, r * 0.78, r * 0.78, 0.33, '#8a6d3b', rc.outline, rc.lw * 0.6);
}

/**
 * Windmill tower and head. The wheel turns with time, so this is drawn live, not baked.
 * @param {CanvasRenderingContext2D} ctx
 * @param {any} p prop
 * @param {any} rc
 * @param {number} time seconds
 * @returns {void}
 */
export function drawWindmill(ctx, p, rc, time) {
  const top = p.def.height - 1.2, b = 0.72, t = 0.14;
  const leg = (sx, sy) => [U(sx * b, sy * b), V(sx * b, sy * b, 0), U(sx * t, sy * t), V(sx * t, sy * t, top)];
  const legs = [leg(-1, -1), leg(1, -1), leg(-1, 1), leg(1, 1)];
  const at = (L, f) => [L[0] + (L[2] - L[0]) * f, L[1] + (L[3] - L[1]) * f];
  for (const pass of [0, 1]) {
    ctx.strokeStyle = pass ? '#8d9496' : rc.outline;
    ctx.lineWidth = pass ? 1.6 : 1.6 + rc.lw * 1.4;
    ctx.beginPath();
    for (const L of legs) { ctx.moveTo(L[0], L[1]); ctx.lineTo(L[2], L[3]); }
    for (const f of [0.25, 0.5, 0.75]) {
      for (const [i, j] of [[0, 1], [1, 3], [3, 2], [2, 0]]) {
        const a = at(legs[i], f), c = at(legs[j], f), d = at(legs[j], f + 0.25);
        ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]);
        if (f < 0.75) { ctx.moveTo(a[0], a[1]); ctx.lineTo(d[0], d[1]); }
      }
    }
    ctx.stroke();
  }
  // Head: hub, wheel facing roughly south-west, tail vane.
  const hu = U(0, 0), hv = V(0, 0, top + 0.45);
  drawBox(ctx, -0.18, -0.18, top, 0.18, 0.18, top + 0.12, '#7b8385', rc.outline, rc.lw * 0.7);
  ctx.strokeStyle = rc.outline; ctx.lineWidth = 2.2 + rc.lw;
  ctx.beginPath(); ctx.moveTo(hu, hv); ctx.lineTo(U(0.9, -0.9), V(0.9, -0.9, top + 0.5)); ctx.stroke();
  ctx.fillStyle = '#b7bdbf';
  ctx.beginPath();
  ctx.moveTo(U(0.7, -0.7), V(0.7, -0.7, top + 0.2)); ctx.lineTo(U(1.3, -1.3), V(1.3, -1.3, top + 0.25));
  ctx.lineTo(U(1.3, -1.3), V(1.3, -1.3, top + 0.95)); ctx.lineTo(U(0.7, -0.7), V(0.7, -0.7, top + 0.8)); ctx.closePath();
  ctx.fill(); ctx.lineWidth = rc.lw * 0.8; ctx.stroke();
  const R = 1.05, spin = time * 1.6, ex = R * HW * 0.95, ey = R * ZP;
  const wu = U(-0.25, 0.25), wv = V(-0.25, 0.25, top + 0.45);
  ctx.fillStyle = '#c4cacc';
  ctx.strokeStyle = rc.outline; ctx.lineWidth = rc.lw * 0.6;
  for (let i = 0; i < 18; i++) {
    const a = spin + (i / 18) * Math.PI * 2, a2 = a + 0.2;
    ctx.beginPath();
    ctx.moveTo(wu + Math.cos(a) * ex * 0.25, wv + Math.sin(a) * ey * 0.25);
    ctx.lineTo(wu + Math.cos(a) * ex, wv + Math.sin(a) * ey);
    ctx.lineTo(wu + Math.cos(a2) * ex, wv + Math.sin(a2) * ey);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.beginPath(); ctx.ellipse(wu, wv, ex, ey, 0, 0, Math.PI * 2); ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = '#5d6567'; ctx.beginPath(); ctx.arc(wu, wv, 3, 0, Math.PI * 2); ctx.fill();
}

function trough(ctx, p, rc) {
  rbox(ctx, p.rot, 0.98, 0.32, 0, 0.6, '#9aa3a6', rc);
  const sw = p.rot & 1, ax = sw ? 0.26 : 0.92, ay = sw ? 0.92 : 0.26;
  ctx.fillStyle = '#3f6f7a';
  ctx.beginPath();
  ctx.moveTo(U(-ax, -ay), V(-ax, -ay, 0.58)); ctx.lineTo(U(ax, -ay), V(ax, -ay, 0.58));
  ctx.lineTo(U(ax, ay), V(ax, ay, 0.58)); ctx.lineTo(U(-ax, ay), V(-ax, ay, 0.58)); ctx.closePath(); ctx.fill();
}

function hoist(ctx, p, rc) {
  drawBox(ctx, -0.04, -0.04, 0, 0.04, 0.04, 2.0, '#b7bdbf', rc.outline, rc.lw * 0.7);
  const R = 1.25, z = 2.0, zr = 1.85;
  ctx.strokeStyle = rc.outline; ctx.lineWidth = 2 + rc.lw;
  const arms = [[R, 0], [0, R], [-R, 0], [0, -R]];
  ctx.beginPath();
  for (const [x, y] of arms) { ctx.moveTo(U(0, 0), V(0, 0, z)); ctx.lineTo(U(x, y), V(x, y, zr)); }
  ctx.stroke();
  ctx.strokeStyle = '#b7bdbf'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = 'rgba(240,236,224,0.8)'; ctx.lineWidth = 0.7;
  ctx.beginPath();
  for (const k of [0.45, 0.7, 0.95]) {
    arms.forEach(([x, y], i) => { const px = U(x * k, y * k), py = V(x * k, y * k, z + (zr - z) * k); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
    ctx.closePath();
  }
  ctx.stroke();
}

function woodpile(ctx, p, rc) {
  const sw = p.rot & 1;
  rbox(ctx, p.rot, 0.92, 0.36, 0, 0.12, '#5d4a35', rc);
  const ends = sw ? 'py' : 'px';
  for (let row = 0; row < 3; row++) {
    const n = 4 - row;
    for (let i = 0; i < n; i++) {
      const off = (i - (n - 1) / 2) * 0.2, z = 0.22 + row * 0.18;
      const x = ends === 'px' ? 0.92 : off, y = ends === 'px' ? off : 0.92;
      const u = U(x, y), v = V(x, y, z);
      ctx.fillStyle = '#b48a5a';
      ctx.beginPath(); ctx.ellipse(u, v, 5.2, 5.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = rc.outline; ctx.lineWidth = rc.lw * 0.8; ctx.stroke();
      ctx.fillStyle = '#8f6a42'; ctx.beginPath(); ctx.arc(u, v, 1.6, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Log bodies behind the ends.
  const g = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = 'destination-over';
  rbox(ctx, p.rot, 0.9, 0.34, 0.1, 0.72, '#7a5a3a', rc);
  ctx.globalCompositeOperation = g;
}

function letterbox(ctx, p, rc) {
  drawBox(ctx, -0.04, -0.04, 0, 0.04, 0.04, 0.85, '#6b4a2e', rc.outline, rc.lw * 0.7);
  drawCylinder(ctx, 0, 0, 0.16, 0.85, 1.15, '#c9442f', rc.outline, rc.lw * 0.8);
  ctx.fillStyle = '#3a2d22';
  ctx.fillRect(U(0.1, 0.1) - 3, V(0.1, 0.1, 1.05), 6, 1.6);
}

function post(ctx, p, rc) {
  drawBox(ctx, -0.06, -0.06, 0, 0.06, 0.06, p.def.height, '#ece5d2', rc.outline, rc.lw * 0.8);
}

/**
 * Low steps: drawn in the flat pass under everything else.
 * @param {CanvasRenderingContext2D} ctx
 * @param {any} p
 * @param {any} rc
 * @returns {void}
 */
export function drawSteps(ctx, p, rc) {
  drawBox(ctx, -0.5, -0.32, 0, 0.5, 0.32, 0.12, '#a29a8a', rc.outline, rc.lw * 0.7);
  drawBox(ctx, -0.5, -0.32, 0.12, 0.5, 0.02, 0.24, '#b0a898', rc.outline, rc.lw * 0.7);
}

function barrier(ctx, p, rc) {
  for (const s of [-0.38, 0.38]) rbox(ctx, p.rot, 0.04, 0.08, 0, 0.75, '#77706a', rc, s, 0);
  rbox(ctx, p.rot, 0.5, 0.05, 0.55, 0.95, '#efeae0', rc);
  const sw = p.rot & 1;
  ctx.fillStyle = '#c9442f';
  for (let k = -0.4; k < 0.45; k += 0.2) {
    const a = k, b = k + 0.1;
    const P = (t, z) => (sw ? [U(0.05, t), V(0.05, t, z)] : [U(t, 0.05), V(t, 0.05, z)]);
    const p0 = P(a, 0.55), p1 = P(b, 0.55), p2 = P(b + 0.08, 0.95), p3 = P(a + 0.08, 0.95);
    ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.lineTo(p3[0], p3[1]); ctx.closePath(); ctx.fill();
  }
}

function bin(ctx, p, rc) {
  drawBox(ctx, -0.28, -0.28, 0, 0.28, 0.28, 0.95, '#2f5d3a', rc.outline, rc.lw * 0.8);
  const lid = p.variant % 2 ? '#d4b23a' : '#b8352a';
  drawBox(ctx, -0.3, -0.31, 0.95, 0.3, 0.29, 1.03, lid, rc.outline, rc.lw * 0.8);
}

/**
 * Litter lying flat on the ground (flat pass).
 * @param {CanvasRenderingContext2D} ctx
 * @param {any} p
 * @param {any} rc
 * @returns {void}
 */
export function drawRubbish(ctx, p, rc) {
  const h = (i) => hashFloat(p.variant * 5 + i, 17, 0x2545);
  const cols = ['#d8d2c0', '#9b4a35', '#6f7d86', '#c9b27a'];
  for (let i = 0; i < 4; i++) {
    const x = (h(i) - 0.5) * 0.7, y = (h(i + 9) - 0.5) * 0.7, s = 0.08 + h(i + 20) * 0.08;
    ctx.fillStyle = cols[(i + p.variant) % cols.length];
    ctx.beginPath();
    ctx.moveTo(U(x - s, y), V(x - s, y, 0)); ctx.lineTo(U(x, y - s), V(x, y - s, 0));
    ctx.lineTo(U(x + s, y + s * 0.4), V(x + s, y + s * 0.4, 0)); ctx.lineTo(U(x, y + s), V(x, y + s, 0)); ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(43,38,32,0.5)'; ctx.lineWidth = 0.6; ctx.stroke();
  }
}

/** Code drawings for the static props, by the prop type's `draw` name. */
export const PROP_DRAW = {
  tank, trough, hoist, woodpile, letterbox, post, barrier, bin,
};

