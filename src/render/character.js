/**
 * Characters as a 3D paper doll: joints are placed in the body's own frame (forward, side, up),
 * turned to the facing angle and projected, then limbs are drawn back to front as thick outlined
 * strokes. Walk, run, sneak and idle poses come from the step phase, so feet never slide.
 */
import { shade } from './color.js';

const HW = 32, HH = 16, ZP = 32;
const PX_PER_M = 40;

// Scratch arrays reused every frame (no allocation while drawing).
const J = new Float64Array(64);
const order = new Int32Array(12);
const depth = new Float64Array(12);
const F = new Float64Array(6);

/** Joint j gets (u, v, depth) for a point in the body frame (forward, side, up). */
function put(j, f, s, z) {
  const x = F[0] + F[2] * f + F[4] * s, y = F[1] + F[3] * f + F[5] * s;
  J[j * 3] = (x - y) * HW; J[j * 3 + 1] = (x + y) * HH - z * ZP; J[j * 3 + 2] = x + y + z;
}

/**
 * Character pose numbers for a mode at a phase. Fills and returns `out` (a shared object by default,
 * so read it before the next call).
 * @param {'walk'|'run'|'sneak'} mode
 * @param {boolean} moving
 * @param {number} phase steps taken (one unit per footstep)
 * @param {number} idleTime seconds standing still
 * @param {any} [out]
 * @returns {{hip:number, lean:number, swing:number, lift:number, arm:number, bob:number, elbow:number}}
 */
export function poseFor(mode, moving, phase, idleTime, out = POSE) {
  const a = phase * Math.PI;
  if (!moving) {
    const breathe = Math.sin(idleTime * 2.2) * 0.008;
    if (mode === 'sneak') return setPose(out, 0.74, 0.16, 0, 0, 0.05, breathe, 0.5);
    return setPose(out, 0.92, 0, 0, 0, 0, breathe, 0.1);
  }
  const s = Math.sin(a);
  if (mode === 'run') return setPose(out, 0.9, 0.12, s * 0.42, 0.16, -s * 0.34, Math.abs(Math.cos(a)) * 0.05, 0.9);
  if (mode === 'sneak') return setPose(out, 0.74, 0.18, s * 0.2, 0.06, -s * 0.08, Math.abs(Math.cos(a)) * 0.015, 0.6);
  return setPose(out, 0.92, 0.02, s * 0.3, 0.08, -s * 0.22, Math.abs(Math.cos(a)) * 0.025, 0.2);
}

/** Shared pose, refilled on every call, so drawing a crowd makes no garbage. */
const POSE = { hip: 0, lean: 0, swing: 0, lift: 0, arm: 0, bob: 0, elbow: 0 };

function setPose(o, hip, lean, swing, lift, arm, bob, elbow) {
  o.hip = hip; o.lean = lean; o.swing = swing; o.lift = lift; o.arm = arm; o.bob = bob; o.elbow = elbow;
  return o;
}

/**
 * Draw a character standing at world (x, y). The context is in world px.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{x:number, y:number, facing:number, mode:string, moving:boolean, phase:number, idleTime:number, backwards?:boolean}} c
 * @param {any} look appearance colours (data/player.json appearance)
 * @param {{outline:string, lw:number}} rc
 * @returns {void}
 */
export function drawCharacter(ctx, c, look, rc) {
  const fx = Math.cos(c.facing), fy = Math.sin(c.facing);
  const sx = -fy, sy = fx;
  const ps = poseFor(/** @type {any} */ (c.mode), c.moving, c.backwards ? -c.phase : c.phase, c.idleTime);
  const a = (c.backwards ? -c.phase : c.phase) * Math.PI;
  let n = 0;
  F[0] = c.x; F[1] = c.y; F[2] = fx; F[3] = fy; F[4] = sx; F[5] = sy;
  const hipZ = ps.hip + ps.bob;
  const chestZ = hipZ + (ps.hip > 0.8 ? 0.5 : 0.46);
  const leanF = ps.lean * 0.5;
  put(0, 0, 0, hipZ);                       // pelvis
  put(1, leanF, 0, chestZ);                 // chest
  put(2, leanF * 1.25, 0, chestZ + 0.2);    // head
  for (let side = 0; side < 2; side++) {
    const sg = side ? 1 : -1, ph = side ? Math.PI : 0;
    const swing = side ? -ps.swing : ps.swing;
    const lift = Math.max(0, Math.cos(a + ph)) * ps.lift;
    const kneeBend = ps.hip < 0.8 ? 0.18 : 0.06 + lift * 0.8;
    put(3 + side * 3, 0, sg * 0.1, hipZ);                                        // hip
    put(4 + side * 3, swing * 0.5 + kneeBend, sg * 0.1, hipZ * 0.52 + lift * 0.6); // knee
    put(5 + side * 3, swing, sg * 0.1, 0.05 + lift);                             // foot
    const arm = side ? ps.arm : -ps.arm;
    put(9 + side * 3, leanF, sg * 0.21, chestZ - 0.04);                            // shoulder
    put(10 + side * 3, leanF + arm * 0.5 + 0.02, sg * 0.24, chestZ - 0.29 + ps.elbow * 0.05); // elbow
    put(11 + side * 3, leanF + arm + ps.elbow * 0.22, sg * 0.23, chestZ - 0.54 + ps.elbow * 0.2); // hand
  }
  // Parts: 0 leg L, 1 leg R, 2 torso, 3 arm L, 4 arm R, 5 head.
  depth[0] = (J[3 * 3 + 2] + J[5 * 3 + 2]) / 2;
  depth[1] = (J[6 * 3 + 2] + J[8 * 3 + 2]) / 2;
  depth[2] = (J[0 * 3 + 2] + J[1 * 3 + 2]) / 2;
  depth[3] = (J[9 * 3 + 2] + J[11 * 3 + 2]) / 2 + 0.05;
  depth[4] = (J[12 * 3 + 2] + J[14 * 3 + 2]) / 2 + 0.05;
  depth[5] = J[2 * 3 + 2] + 0.2;
  for (let i = 0; i < 6; i++) { order[i] = i; n++; }
  for (let i = 1; i < n; i++) {
    const k = order[i];
    let j = i - 1;
    while (j >= 0 && depth[order[j]] > depth[k]) { order[j + 1] = order[j]; j--; }
    order[j + 1] = k;
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const towardCamera = fx + fy > -0.2;
  for (let i = 0; i < n; i++) {
    const p = order[i];
    if (p === 0 || p === 1) {
      const b = p === 0 ? 3 : 6;
      limb(ctx, b, b + 1, b + 2, 0.15 * PX_PER_M, look.pants, rc);
      boot(ctx, b + 2, fx, fy, look.boots, rc);
    } else if (p === 2) {
      limb(ctx, 0, 1, -1, 0.31 * PX_PER_M, look.shirt, rc);
      // Belt line.
      ctx.strokeStyle = shade(look.pants, -0.2); ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(J[0] - 5.5, J[1] - 2); ctx.lineTo(J[0] + 5.5, J[1] - 2); ctx.stroke();
    } else if (p === 3 || p === 4) {
      const b = p === 3 ? 9 : 12;
      limb(ctx, b, b + 1, b + 2, 0.095 * PX_PER_M, look.skin, rc);
      // Singlet strap over the shoulder.
      ctx.fillStyle = look.shirt;
      ctx.beginPath(); ctx.arc(J[b * 3], J[b * 3 + 1] + 0.5, 0.06 * PX_PER_M, 0, Math.PI * 2); ctx.fill();
    } else {
      head(ctx, fx, fy, towardCamera, look, rc);
    }
  }
  ctx.lineCap = 'butt';
}

function limb(ctx, a, b, c, width, color, rc) {
  for (let pass = 0; pass < 2; pass++) {
    ctx.strokeStyle = pass ? color : rc.outline;
    ctx.lineWidth = pass ? width : width + rc.lw * 2;
    ctx.beginPath();
    ctx.moveTo(J[a * 3], J[a * 3 + 1]);
    ctx.lineTo(J[b * 3], J[b * 3 + 1]);
    if (c >= 0) ctx.lineTo(J[c * 3], J[c * 3 + 1]);
    ctx.stroke();
  }
  // Light edge on the upper-left of the limb.
  ctx.strokeStyle = shade(color, 0.14);
  ctx.lineWidth = width * 0.3;
  ctx.beginPath();
  ctx.moveTo(J[a * 3] - width * 0.22, J[a * 3 + 1]);
  ctx.lineTo(J[b * 3] - width * 0.22, J[b * 3 + 1]);
  ctx.stroke();
}

function boot(ctx, j, fx, fy, color, rc) {
  const u = J[j * 3], v = J[j * 3 + 1];
  const du = (fx - fy) * HW * 0.11, dv = (fx + fy) * HH * 0.11;
  for (let pass = 0; pass < 2; pass++) {
    ctx.strokeStyle = pass ? color : rc.outline;
    ctx.lineWidth = pass ? 5.2 : 5.2 + rc.lw * 2;
    ctx.beginPath(); ctx.moveTo(u - du * 0.4, v - dv * 0.4 + 1); ctx.lineTo(u + du, v + dv + 1); ctx.stroke();
  }
}

function head(ctx, fx, fy, toward, look, rc) {
  const u = J[6], v = J[7] - 2;
  const r = 0.115 * PX_PER_M;
  ctx.fillStyle = look.skin;
  ctx.strokeStyle = rc.outline;
  ctx.lineWidth = rc.lw;
  ctx.beginPath(); ctx.arc(u, v, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // Hair covers the back of the head.
  const fu = (fx - fy) * 0.7, fv = (fx + fy) * 0.35;
  ctx.fillStyle = look.hair;
  ctx.beginPath(); ctx.arc(u - fu * r * 0.55, v - fv * r * 0.55 - (toward ? 0 : 1), r * (toward ? 0.78 : 0.95), 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = look.skin;
  if (toward) { ctx.beginPath(); ctx.arc(u + fu * r * 0.35, v + fv * r * 0.35 + 1, r * 0.72, 0, Math.PI * 2); ctx.fill(); }
  // Wide-brimmed hat.
  const bv = v - r * 0.55;
  ctx.fillStyle = look.hat;
  ctx.beginPath(); ctx.ellipse(u, bv, r * 1.75, r * 0.75, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = look.hatBand;
  ctx.beginPath(); ctx.ellipse(u, bv - 1.5, r * 0.95, r * 0.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = shade(look.hat, 0.08);
  ctx.beginPath();
  ctx.ellipse(u, bv - r * 0.75, r * 0.85, r * 0.45, 0, 0, Math.PI * 2);
  ctx.moveTo(u - r * 0.85, bv - r * 0.75); ctx.lineTo(u - r * 0.95, bv - 1.5); ctx.lineTo(u + r * 0.95, bv - 1.5); ctx.lineTo(u + r * 0.85, bv - r * 0.75);
  ctx.fill();
  ctx.beginPath(); ctx.ellipse(u, bv - r * 0.75, r * 0.85, r * 0.45, 0, Math.PI, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(u - r * 0.95, bv - 1.5); ctx.lineTo(u - r * 0.85, bv - r * 0.75); ctx.moveTo(u + r * 0.95, bv - 1.5); ctx.lineTo(u + r * 0.85, bv - r * 0.75); ctx.stroke();
}
