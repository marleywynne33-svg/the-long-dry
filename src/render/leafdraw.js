/**
 * Door and gate leaves: per-frame swing pose and sort box, and drawing (solid panel or gate bars).
 */
import { shade } from './color.js';
import { leafPose } from '../world/doorgeom.js';
import { setBox } from './drawable.js';
import { drawBar } from './bardraw.js';

const HW = 32, HH = 16, ZP = 32;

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
  // Pull the long sides in past the frame posts at the hinge, so leaf and post never intersect.
  const ins = Math.max(0.03, d.frame / 2 + 0.025);
  if (x1 - x0 > 0.2) { x0 += ins; x1 -= ins; }
  if (y1 - y0 > 0.2) { y0 += ins; y1 -= ins; }
  // A door upstairs (Milestone 6B) stands a storey up: its box, and its picture (lift, in drawLeaf).
  const L = d.lift || 0;
  setBox(d, x0, y0, L, x1, y1, L + d.height);
  const r = d.rect;
  r[0] = Infinity; r[1] = Infinity; r[2] = -Infinity; r[3] = -Infinity;
  for (let i = 0; i < 8; i += 2) {
    const u = (q[i] - q[i + 1]) * HW, v = (q[i] + q[i + 1]) * HH - L * ZP;
    if (u < r[0]) r[0] = u;
    if (u > r[2]) r[2] = u;
    if (v - d.height * ZP < r[1]) r[1] = v - d.height * ZP;
    if (v > r[3]) r[3] = v;
  }
  r[0] -= d.pad; r[1] -= d.pad; r[2] += d.pad; r[3] += d.pad;
  d.amount = amount; d.pose = p;
}

/** Distance along a span: positive from the start, negative (or -0) back from the end. */
function along(v, span) {
  return v < 0 || Object.is(v, -0) ? span + v : v;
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
  const door = d.door;
  // Shake while being bashed; a storey up if it is upstairs.
  const shaking = door.shake > 0, lifted = !!d.lift;
  if (shaking || lifted) { ctx.save(); ctx.translate(shaking ? Math.sin(rc.time * 80) * 1.6 : 0, (shaking ? Math.cos(rc.time * 63) * 0.6 : 0) - (d.lift || 0) * ZP); }
  if (d.style) drawGateLeaf(ctx, d, rc);
  else drawDoorLeaf(ctx, d, rc, q, H, p);
  if (door.hp < door.maxHp) damage(ctx, d, q, H, door);
  if (door.bar || door.splinters) drawBar(ctx, door, rc, { sill: 0.2, head: d.height, wall: d.type.thickness / 2 });
  if (shaking || lifted) ctx.restore();
}

/** Splits across the leaf, more as it loses health; a broken leaf also loses a panel. */
function damage(ctx, d, q, H, door) {
  const hurt = 1 - door.hp / door.maxHp;
  // The broad face toward the camera: the two long corners on the side with the larger x + y.
  const front = q[0] + q[1] > q[6] + q[7] ? 0 : 6;
  const ax = q[front], ay = q[front + 1], bx = q[front === 0 ? 2 : 4], by = q[front === 0 ? 3 : 5];
  ctx.strokeStyle = 'rgba(30, 20, 12, 0.85)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  const n = Math.ceil(hurt * 5);
  for (let i = 0; i < n; i++) {
    const t = 0.25 + 0.5 * ((i * 0.37) % 1), z = H * (0.35 + 0.4 * ((i * 0.61) % 1));
    const x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
    P(ctx, x, y, z, true);
    P(ctx, x + (bx - ax) * 0.12, y + (by - ay) * 0.12, z + 0.25, false);
    P(ctx, x - (bx - ax) * 0.08, y - (by - ay) * 0.08, z - 0.3, false);
  }
  ctx.stroke();
  if (door.broken && !d.style) {
    ctx.fillStyle = '#2a2018';
    ctx.beginPath();
    P(ctx, ax + (bx - ax) * 0.2, ay + (by - ay) * 0.2, H * 0.85, true);
    P(ctx, ax + (bx - ax) * 0.75, ay + (by - ay) * 0.75, H * 0.78, false);
    P(ctx, ax + (bx - ax) * 0.6, ay + (by - ay) * 0.6, H * 0.5, false);
    P(ctx, ax + (bx - ax) * 0.3, ay + (by - ay) * 0.3, H * 0.56, false);
    ctx.closePath(); ctx.fill();
  }
}

function drawDoorLeaf(ctx, d, rc, q, H, p) {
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
      for (let k = 0; k < 4; k += 2) {
        const z0 = PANELS[k], z1 = PANELS[k + 1];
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

// Gate bars as [start, z0, end, z1]; a negative start or end counts back from the leaf's far end,
// and a negative z counts down from the top. Two stiles, three rails and a brace.
const GATE_BARS = [0.04, 0.1, 0.04, -0.05, -0.04, 0.1, -0.04, -0.05, 0, 0.18, -0, 0.18, 0, 0.6, -0, 0.6, 0, -0.08, -0, -0.08, 0.04, 0.18, -0.04, -0.08];
const PANELS = [0.2, 0.95, 1.12, 1.88];

function drawGateLeaf(ctx, d, rc) {
  const p = d.pose, L = p.length, H = d.height;
  for (let pass = 0; pass < 2; pass++) {
    ctx.strokeStyle = pass ? d.style.rail : rc.outline;
    ctx.lineWidth = pass ? 2.4 : 2.4 + rc.lw * 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let k = 0; k < GATE_BARS.length; k += 4) {
      const s0 = along(GATE_BARS[k], L), z0 = along(GATE_BARS[k + 1], H);
      const s1 = along(GATE_BARS[k + 2], L), z1 = along(GATE_BARS[k + 3], H);
      const ax = p.hx + p.dx * s0, ay = p.hy + p.dy * s0, bx = p.hx + p.dx * s1, by = p.hy + p.dy * s1;
      ctx.moveTo((ax - ay) * HW, (ax + ay) * HH - z0 * ZP);
      ctx.lineTo((bx - by) * HW, (bx + by) * HH - z1 * ZP);
    }
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
}
