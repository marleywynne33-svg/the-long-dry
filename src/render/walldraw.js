/**
 * Drawing of walls, lintels, door posts, fences and door or gate leaves.
 * Walls show their long face toward +y (N edges) or +x (W edges): that is the side the camera sees.
 */
import { facePath, strokeBox } from './shapes.js';
import { shade } from './color.js';
import { leafPose } from '../world/doorgeom.js';
import { setBox } from './drawable.js';

const HW = 32, HH = 16, ZP = 32;

/** Screen point on a wall's long face: `along` the edge, at height z. */
function fu(d, along) { return d.side === 'N' ? (along - (d.c + d.t)) * HW : (d.c + d.t - along) * HW; }
function fv(d, along, z) { return d.side === 'N' ? (along + d.c + d.t) * HH - z * ZP : (d.c + d.t + along) * HH - z * ZP; }

function faceQuad(ctx, d, a0, a1, z0, z1) {
  ctx.beginPath();
  ctx.moveTo(fu(d, a0), fv(d, a0, z0));
  ctx.lineTo(fu(d, a1), fv(d, a1, z0));
  ctx.lineTo(fu(d, a1), fv(d, a1, z1));
  ctx.lineTo(fu(d, a0), fv(d, a0, z1));
  ctx.closePath();
}

function line(ctx, d, a0, z0, a1, z1) {
  ctx.moveTo(fu(d, a0), fv(d, a0, z0));
  ctx.lineTo(fu(d, a1), fv(d, a1, z1));
}

/** Fill a wall box: long face, end face, top cap. */
function wallBox(ctx, d, b, color, cap) {
  const longFace = d.side === 'N' ? 'py' : 'px', endFace = d.side === 'N' ? 'px' : 'py';
  ctx.fillStyle = d.side === 'N' ? color : shade(color, -0.08);
  facePath(ctx, b[0], b[1], b[2], b[3], b[4], b[5], longFace); ctx.fill();
  ctx.fillStyle = shade(color, -0.22);
  facePath(ctx, b[0], b[1], b[2], b[3], b[4], b[5], endFace); ctx.fill();
  ctx.fillStyle = cap;
  facePath(ctx, b[0], b[1], b[2], b[3], b[4], b[5], 'top'); ctx.fill();
}

function pattern(ctx, d, a0, a1, z0, z1, rc) {
  const m = d.mat;
  if (!m) return;
  ctx.strokeStyle = m.line;
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  if (m.board) for (let z = m.board; z < z1 - 0.02; z += m.board) if (z > z0 + 0.02) line(ctx, d, a0, z, a1, z);
  const step = m.vgroove || m.rib || 0;
  if (step) for (let a = Math.ceil(a0 / step) * step; a < a1 - 0.02; a += step) if (a > a0 + 0.02) line(ctx, d, a, z0, a, z1);
  ctx.stroke();
  if (rc.lw && m.board) {
    // Skirting shadow along the foot of weatherboards.
    ctx.strokeStyle = shade(m.color, -0.25);
    ctx.beginPath(); line(ctx, d, a0, z0 + 0.04, a1, z0 + 0.04); ctx.stroke();
  }
}

/**
 * Plain wall segment, optionally with a window.
 * @param {CanvasRenderingContext2D} ctx
 * @param {any} d
 * @param {any} rc
 * @returns {void}
 */
export function drawWall(ctx, d, rc) {
  const b = d.box, m = d.mat;
  const color = m ? m.color : '#d8d0b8';
  wallBox(ctx, d, b, color, shade(color, 0.3));
  pattern(ctx, d, d.a0, d.a1, 0, d.type.height, rc);
  if (d.window) drawWindow(ctx, d, rc);
  strokeBox(ctx, b[0], b[1], b[2], b[3], b[4], b[5], rc.outline, rc.lw);
}

function drawWindow(ctx, d, rc) {
  const lo = d.side === 'N' ? d.x : d.y, c = d.colors, h = d.heights;
  const w0 = lo + 0.2, w1 = lo + 0.8, f = 0.05;
  ctx.fillStyle = c.frame;
  faceQuad(ctx, d, w0 - f, w1 + f, h.windowSill - f, h.windowHead + f); ctx.fill();
  const lit = rc.night > 0.3 && (rc.roomLit(d.front) || rc.roomLit(d.back));
  ctx.fillStyle = lit ? c.glassLit : c.glass;
  faceQuad(ctx, d, w0 + 0.02, w1 - 0.02, h.windowSill + 0.02, h.windowHead - 0.02); ctx.fill();
  if (!lit) {
    ctx.strokeStyle = c.glassShine;
    ctx.lineWidth = 2;
    ctx.beginPath(); line(ctx, d, w0 + 0.12, h.windowSill + 0.15, w0 + 0.3, h.windowHead - 0.25); ctx.stroke();
  }
  ctx.strokeStyle = c.frame;
  ctx.lineWidth = 1.6;
  ctx.beginPath(); line(ctx, d, (w0 + w1) / 2, h.windowSill, (w0 + w1) / 2, h.windowHead); ctx.stroke();
  ctx.strokeStyle = rc.outline;
  ctx.lineWidth = rc.lw * 0.8;
  faceQuad(ctx, d, w0 - f, w1 + f, h.windowSill - f, h.windowHead + f); ctx.stroke();
}

/**
 * Door post or short wall stub beside a doorway.
 * @param {CanvasRenderingContext2D} ctx
 * @param {any} d
 * @param {any} rc
 * @returns {void}
 */
export function drawPost(ctx, d, rc) {
  const b = d.box;
  const color = d.part === 'post' ? d.colors.frame : d.mat ? d.mat.color : '#d8d0b8';
  wallBox(ctx, d, b, color, shade(color, 0.3));
  strokeBox(ctx, b[0], b[1], b[2], b[3], b[4], b[5], rc.outline, rc.lw);
}

/**
 * Wall above a doorway or opening.
 * @param {CanvasRenderingContext2D} ctx
 * @param {any} d
 * @param {any} rc
 * @returns {void}
 */
export function drawLintel(ctx, d, rc) {
  const b = d.box, m = d.mat;
  const color = m ? m.color : '#d8d0b8';
  wallBox(ctx, d, b, color, shade(color, 0.3));
  pattern(ctx, d, d.a0, d.a1, b[2], b[5], rc);
  if (d.feature === 2) {
    ctx.fillStyle = d.colors.frame;
    const lo = d.side === 'N' ? d.x : d.y;
    faceQuad(ctx, d, lo, lo + 1, b[2], b[2] + 0.07); ctx.fill();
  }
  strokeBox(ctx, b[0], b[1], b[2], b[3], b[4], b[5], rc.outline, rc.lw);
}

function edgeBox(d, s0, s1, z0, z1, half) {
  return d.side === 'N' ? [s0, d.c - half, z0, s1, d.c + half, z1] : [d.c - half, s0, z0, d.c + half, s1, z1];
}

function solid(ctx, b, color, rc) {
  ctx.fillStyle = color;
  facePath(ctx, b[0], b[1], b[2], b[3], b[4], b[5], 'py'); ctx.fill();
  ctx.fillStyle = shade(color, -0.2);
  facePath(ctx, b[0], b[1], b[2], b[3], b[4], b[5], 'px'); ctx.fill();
  ctx.fillStyle = shade(color, 0.15);
  facePath(ctx, b[0], b[1], b[2], b[3], b[4], b[5], 'top'); ctx.fill();
  strokeBox(ctx, b[0], b[1], b[2], b[3], b[4], b[5], rc.outline, rc.lw * 0.8);
}

/**
 * One metre of fence: posts, rails or wires, balusters.
 * @param {CanvasRenderingContext2D} ctx
 * @param {any} d
 * @param {any} rc
 * @returns {void}
 */
export function drawFence(ctx, d, rc) {
  const s = d.style, h = d.type.height, lo = d.side === 'N' ? d.x : d.y, hi = lo + 1;
  const pr = s.balusters ? 0.05 : d.type.style === 'wire' ? 0.035 : 0.065;
  const every = s.postEvery || 1;
  const postAt = (a) => d.gate || every === 1 || Math.round(a) % every === 0;
  if (postAt(lo)) solid(ctx, edgeBox(d, lo - pr, lo + pr, 0, h, pr), s.post, rc);
  if (!d.gate) {
    if (s.wires) {
      ctx.strokeStyle = s.wire;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      for (const z of s.wires) {
        const a = d.side === 'N' ? [lo, d.c] : [d.c, lo], e = d.side === 'N' ? [hi, d.c] : [d.c, hi];
        ctx.moveTo((a[0] - a[1]) * HW, (a[0] + a[1]) * HH - z * ZP);
        ctx.lineTo((e[0] - e[1]) * HW, (e[0] + e[1]) * HH - z * ZP);
      }
      ctx.stroke();
    }
    if (s.balusters) {
      solid(ctx, edgeBox(d, lo + pr, hi - pr, 0.06, 0.12, 0.03), s.rail, rc);
      for (let a = lo + s.balusters; a < hi - pr; a += s.balusters) solid(ctx, edgeBox(d, a - 0.018, a + 0.018, 0.12, s.rails[0], 0.018), s.rail, rc);
    }
    for (const z of s.rails || []) solid(ctx, edgeBox(d, lo + pr, hi - pr, z - 0.05, z + 0.05, 0.035), s.rail, rc);
  }
  if (d.endPost && postAt(hi)) solid(ctx, edgeBox(d, hi - pr, hi + pr, 0, h, pr), s.post, rc);
}

/**
 * Per-frame update of a door or gate leaf: interpolated swing, corner polygon and sort box.
 * @param {any} d
 * @param {any} rc
 * @returns {void}
 */
export function updateLeaf(d, rc) {
  const door = d.door;
  const prev = door.animPrev ?? door.anim;
  const amount = prev + (door.anim - prev) * rc.alphaT;
  const p = leafPose(door, d.frame, amount, door.swing);
  const h = d.thick / 2, nx = -p.dy, ny = p.dx, ex = p.hx + p.dx * p.length, ey = p.hy + p.dy * p.length;
  const q = d.poly;
  q[0] = p.hx + nx * h; q[1] = p.hy + ny * h; q[2] = ex + nx * h; q[3] = ey + ny * h;
  q[4] = ex - nx * h; q[5] = ey - ny * h; q[6] = p.hx - nx * h; q[7] = p.hy - ny * h;
  let x0 = Math.min(q[0], q[2], q[4], q[6]), x1 = Math.max(q[0], q[2], q[4], q[6]);
  let y0 = Math.min(q[1], q[3], q[5], q[7]), y1 = Math.max(q[1], q[3], q[5], q[7]);
  if (x1 - x0 > 0.2) { x0 += 0.03; x1 -= 0.03; }
  if (y1 - y0 > 0.2) { y0 += 0.03; y1 -= 0.03; }
  setBox(d, x0, y0, 0, x1, y1, d.height);
  const r = d.rect;
  r[0] = Infinity; r[1] = Infinity; r[2] = -Infinity; r[3] = -Infinity;
  for (let i = 0; i < 8; i += 2) {
    const u = (q[i] - q[i + 1]) * HW, v = (q[i] + q[i + 1]) * HH;
    if (u < r[0]) r[0] = u;
    if (u > r[2]) r[2] = u;
    if (v - d.height * ZP < r[1]) r[1] = v - d.height * ZP;
    if (v > r[3]) r[3] = v;
  }
  r[0] -= d.pad; r[1] -= d.pad; r[2] += d.pad; r[3] += d.pad;
  d.amount = amount; d.pose = p;
}

function P(ctx, x, y, z, first) {
  const u = (x - y) * HW, v = (x + y) * HH - z * ZP;
  if (first) ctx.moveTo(u, v); else ctx.lineTo(u, v);
}

/**
 * Draw a door leaf (solid panel) or a gate leaf (rails and brace).
 * @param {CanvasRenderingContext2D} ctx
 * @param {any} d
 * @param {any} rc
 * @returns {void}
 */
export function drawLeaf(ctx, d, rc) {
  const q = d.poly, H = d.height, p = d.pose;
  if (!p) return;
  if (d.style) return drawGateLeaf(ctx, d, rc);
  const col = d.colors.door;
  const cx = (q[0] + q[4]) / 2, cy = (q[1] + q[5]) / 2;
  for (let i = 0; i < 4; i++) {
    const ax = q[i * 2], ay = q[i * 2 + 1], bx = q[((i + 1) % 4) * 2], by = q[((i + 1) % 4) * 2 + 1];
    let nx = by - ay, ny = -(bx - ax);
    if (nx * ((ax + bx) / 2 - cx) + ny * ((ay + by) / 2 - cy) < 0) { nx = -nx; ny = -ny; }
    const l = Math.hypot(nx, ny) || 1;
    nx /= l; ny /= l;
    if (nx + ny <= 1e-6) continue;
    ctx.fillStyle = shade(col, -0.22 * Math.max(0, nx) - 0.06 * Math.max(0, -ny));
    ctx.beginPath();
    P(ctx, ax, ay, H, true); P(ctx, bx, by, H, false); P(ctx, bx, by, 0, false); P(ctx, ax, ay, 0, false);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = rc.outline; ctx.lineWidth = rc.lw * 0.8; ctx.stroke();
    if (Math.hypot(bx - ax, by - ay) > 0.3) {
      // Recessed panels and a knob on the broad face.
      const dx = (bx - ax), dy = (by - ay);
      ctx.fillStyle = d.colors.doorPanel;
      for (const [z0, z1] of [[0.2, 0.95], [1.12, 1.88]]) {
        ctx.beginPath();
        P(ctx, ax + dx * 0.15, ay + dy * 0.15, z1, true); P(ctx, ax + dx * 0.85, ay + dy * 0.85, z1, false);
        P(ctx, ax + dx * 0.85, ay + dy * 0.85, z0, false); P(ctx, ax + dx * 0.15, ay + dy * 0.15, z0, false);
        ctx.closePath(); ctx.fill();
      }
      const t = Math.hypot(ax - p.hx, ay - p.hy) < Math.hypot(bx - p.hx, by - p.hy) ? 0.88 : 0.12;
      const kx = ax + dx * t, ky = ay + dy * t;
      ctx.fillStyle = d.colors.knob;
      ctx.beginPath(); ctx.arc((kx - ky) * HW, (kx + ky) * HH - 1.0 * ZP, 2.2, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.fillStyle = shade(col, 0.15);
  ctx.beginPath();
  for (let i = 0; i < 4; i++) P(ctx, q[i * 2], q[i * 2 + 1], H, i === 0);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = rc.outline; ctx.lineWidth = rc.lw * 0.8; ctx.stroke();
}

function drawGateLeaf(ctx, d, rc) {
  const p = d.pose, L = p.length, H = d.height;
  const pt = (s, z) => [(p.hx + p.dx * s - (p.hy + p.dy * s)) * HW, (p.hx + p.dx * s + p.hy + p.dy * s) * HH - z * ZP];
  const bars = [[0.04, 0.1, 0.04, H - 0.05], [L - 0.04, 0.1, L - 0.04, H - 0.05], [0, 0.18, L, 0.18], [0, 0.6, L, 0.6], [0, H - 0.08, L, H - 0.08], [0.04, 0.18, L - 0.04, H - 0.08]];
  for (const pass of [0, 1]) {
    ctx.strokeStyle = pass ? d.style.rail : rc.outline;
    ctx.lineWidth = pass ? 2.4 : 2.4 + rc.lw * 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const [s0, z0, s1, z1] of bars) {
      const a = pt(s0, z0), b = pt(s1, z1);
      ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
    }
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
}
