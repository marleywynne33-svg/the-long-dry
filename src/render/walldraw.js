/**
 * Drawing of walls, lintels, door posts and fences (door and gate leaves: leafdraw.js).
 * Walls show their long face toward +y (N edges) or +x (W edges): that is the side the camera sees.
 */
import { facePath, strokeBox } from './shapes.js';
import { shade } from './color.js';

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
  pattern(ctx, d, d.a0, d.a1, 0, d.hh ?? d.type.height, rc);
  if (d.window) drawWindow(ctx, d, rc);
  strokeBox(ctx, b[0], b[1], b[2], b[3], b[4], b[5], rc.outline, rc.lw);
}

function drawWindow(ctx, d, rc) {
  const lo = d.side === 'N' ? d.x : d.y, c = d.colors, h = d.heights;
  const w0 = lo + 0.2, w1 = lo + 0.8, f = 0.05;
  ctx.fillStyle = c.frame;
  faceQuad(ctx, d, w0 - f, w1 + f, h.windowSill - f, h.windowHead + f); ctx.fill();
  const lit = rc.night > 0.3 && (rc.roomLit(d.front) || rc.roomLit(d.back));
  const state = rc.winState || 'whole';
  ctx.fillStyle = state === 'broken' ? '#2a2723' : lit ? c.glassLit : c.glass;
  faceQuad(ctx, d, w0 + 0.02, w1 - 0.02, h.windowSill + 0.02, h.windowHead - 0.02); ctx.fill();
  if (state !== 'whole') windowDamage(ctx, d, w0, w1, h, c, state, lit);
  if (!lit && state === 'whole') {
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

/** Cracks across the glass, or a broken pane with jagged shards left in the frame. */
function windowDamage(ctx, d, w0, w1, h, c, state, lit) {
  const s0 = h.windowSill, s1 = h.windowHead, m = (w0 + w1) / 2;
  if (state === 'broken') {
    ctx.fillStyle = lit ? c.glassLit : c.glass;
    for (const [a0, a1, z0, z1] of [[w0 + 0.02, w0 + 0.16, s1 - 0.02, s1 - 0.45], [w1 - 0.18, w1 - 0.02, s1 - 0.02, s1 - 0.3], [w0 + 0.02, w0 + 0.12, s0 + 0.02, s0 + 0.25], [m + 0.05, w1 - 0.02, s0 + 0.02, s0 + 0.18]]) {
      ctx.beginPath();
      ctx.moveTo(fu(d, a0), fv(d, a0, z0)); ctx.lineTo(fu(d, a1), fv(d, a1, z0)); ctx.lineTo(fu(d, a0), fv(d, a0, z1)); ctx.closePath();
      ctx.fill();
    }
    return;
  }
  ctx.strokeStyle = 'rgba(235, 240, 240, 0.8)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  line(ctx, d, m - 0.1, (s0 + s1) / 2, w0 + 0.05, s1 - 0.1);
  line(ctx, d, m - 0.1, (s0 + s1) / 2, w1 - 0.06, s0 + 0.2);
  line(ctx, d, m - 0.1, (s0 + s1) / 2, w0 + 0.1, s0 + 0.12);
  line(ctx, d, m - 0.1, (s0 + s1) / 2, m + 0.15, s1 - 0.05);
  ctx.stroke();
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

const EB = new Float64Array(6);

/** Box along an edge, written into one shared scratch array (use it before the next call). */
function edgeBox(d, s0, s1, z0, z1, half) {
  if (d.side === 'N') { EB[0] = s0; EB[1] = d.c - half; EB[3] = s1; EB[4] = d.c + half; }
  else { EB[0] = d.c - half; EB[1] = s0; EB[3] = d.c + half; EB[4] = s1; }
  EB[2] = z0; EB[5] = z1;
  return EB;
}

/** Fence posts stand every `every` metres (1 = at every edge end). */
function postAt(a, every) {
  return every === 1 || Math.round(a) % every === 0;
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
  if (d.gate) {
    const a = d.postEnd === 'hi' ? hi : lo;
    solid(ctx, edgeBox(d, a - pr, a + pr, 0, h, pr), s.post, rc);
    return;
  }
  if (postAt(lo, every)) solid(ctx, edgeBox(d, lo - pr, lo + pr, 0, h, pr), s.post, rc);
  {
    if (s.wires) {
      ctx.strokeStyle = s.wire;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      const ax = d.side === 'N' ? lo : d.c, ay = d.side === 'N' ? d.c : lo;
      const ex = d.side === 'N' ? hi : d.c, ey = d.side === 'N' ? d.c : hi;
      for (let k = 0; k < s.wires.length; k++) {
        const z = s.wires[k];
        ctx.moveTo((ax - ay) * HW, (ax + ay) * HH - z * ZP);
        ctx.lineTo((ex - ey) * HW, (ex + ey) * HH - z * ZP);
      }
      ctx.stroke();
    }
    if (s.balusters) {
      solid(ctx, edgeBox(d, lo + pr, hi - pr, 0.06, 0.12, 0.03), s.rail, rc);
      for (let a = lo + s.balusters; a < hi - pr; a += s.balusters) solid(ctx, edgeBox(d, a - 0.018, a + 0.018, 0.12, s.rails[0], 0.018), s.rail, rc);
    }
    if (s.rails) for (let k = 0; k < s.rails.length; k++) solid(ctx, edgeBox(d, lo + pr, hi - pr, s.rails[k] - 0.05, s.rails[k] + 0.05, 0.035), s.rail, rc);
    if (s.palings) {
      // A paling fence: boards side by side from the ground to the top, every other one a little shorter, on the rails.
      const step = (hi - lo - 2 * pr) / s.palings;
      for (let k = 0; k < s.palings; k++) {
        const a = lo + pr + step * k;
        solid(ctx, edgeBox(d, a + 0.006, a + step - 0.006, 0.03, h - (k % 2 ? 0.07 : 0.02), 0.022), s.paling, rc);
      }
    }
  }
  if (d.endPost && postAt(hi, every)) solid(ctx, edgeBox(d, hi - pr, hi + pr, 0, h, pr), s.post, rc);
}
