/**
 * Characters as a 3D paper doll: joints come from src/render/poses.js in the body's own frame,
 * are blended from the previous pose (so changes of action never pop), turned to the facing angle
 * and projected; limbs are drawn back to front as thick outlined strokes. Feet follow the step
 * phase, so they never slide. Zombies have no hat, a blood mark and their own colours; a hit makes
 * the target flash white for a moment.
 */
import { shade, mix } from './color.js';
import { buildPose, JOINTS, HEAD, HAND_R, TIP, tiltFor } from './poses.js';

const HW = 32, HH = 16, ZP = 32;
const PX_PER_M = 40;
const BLEND_SECONDS = 0.12;

// Scratch arrays reused every frame (no allocation while drawing).
const J = new Float64Array(JOINTS * 3);
const P = new Float64Array(JOINTS * 3);
const order = new Int32Array(8);
const depth = new Float64Array(8);
const F = new Float64Array(7);
let FL = 0;
/** A colour pushed toward white while the character flashes from a hit. */
function col(hex) { return FL ? mix(hex, '#ffffff', FL * 0.5) : hex; }
const DEFAULTS = { kind: 'player', action: 'none', actionKind: 'none', k: 0, weapon: null, weaponLength: 0.85, time: 0, flash: 0 };

/** Joint j gets (u, v, depth) for a point in the body frame (forward, side, up). */
function put(j, f, s, z) {
  const x = F[0] + F[2] * f + F[4] * s, y = F[1] + F[3] * f + F[5] * s;
  // F[6] lifts the whole figure (lying on a bed or couch).
  J[j * 3] = (x - y) * HW; J[j * 3 + 1] = (x + y) * HH - (z + F[6]) * ZP; J[j * 3 + 2] = x + y + z + F[6];
}

/**
 * The pose key: blending restarts whenever it changes.
 * @param {any} c
 * @returns {string}
 */
function poseKey(c) {
  return c.action + ':' + c.actionKind + ':' + (c.moving ? c.mode : 'still');
}

/**
 * Draw a character standing (or lying) at world (x, y). The context is in world px. The view
 * object c keeps its own blend memory between frames.
 * @param {CanvasRenderingContext2D} ctx
 * @param {any} c view: x, y, facing, mode, moving, phase, idleTime, backwards, and optionally kind,
 *   action, actionKind, k, weapon, weaponLength, weaponColour, time, flash, dt
 * @param {any} look appearance colours (data/player.json appearance, or a zombie's look)
 * @param {{outline:string, lw:number}} rc
 * @returns {void}
 */
export function drawCharacter(ctx, c, look, rc) {
  for (const k in DEFAULTS) if (c[k] === undefined) c[k] = DEFAULTS[k];
  const fx = Math.cos(c.facing), fy = Math.sin(c.facing);
  F[0] = c.x; F[1] = c.y; F[2] = fx; F[3] = fy; F[4] = -fy; F[5] = fx; F[6] = (c.lift || 0) + (c.h || 0);
  buildPose(c, P);
  blend(c);
  for (let j = 0; j < JOINTS; j++) put(j, P[j * 3], P[j * 3 + 1], P[j * 3 + 2]);
  FL = c.flash > 0 ? Math.min(1, c.flash) : 0;
  // Parts: 0 leg L, 1 leg R, 2 torso, 3 arm L, 4 arm R, 5 head, 6 weapon.
  depth[0] = (J[3 * 3 + 2] + J[5 * 3 + 2]) / 2;
  depth[1] = (J[6 * 3 + 2] + J[8 * 3 + 2]) / 2;
  depth[2] = (J[0 * 3 + 2] + J[1 * 3 + 2]) / 2;
  depth[3] = (J[9 * 3 + 2] + J[11 * 3 + 2]) / 2 + 0.05;
  depth[4] = (J[12 * 3 + 2] + J[14 * 3 + 2]) / 2 + 0.05;
  depth[5] = J[HEAD * 3 + 2] + 0.2;
  depth[6] = (J[HAND_R * 3 + 2] + J[TIP * 3 + 2]) / 2 + 0.03;
  const parts = c.weapon ? 7 : 6;
  for (let i = 0; i < parts; i++) order[i] = i;
  for (let i = 1; i < parts; i++) {
    const k = order[i];
    let j = i - 1;
    while (j >= 0 && depth[order[j]] > depth[k]) { order[j + 1] = order[j]; j--; }
    order[j + 1] = k;
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const zombie = c.kind === 'zombie';
  const lying = tiltFor(c) > 0.6;
  const towardCamera = fx + fy > -0.2;
  for (let i = 0; i < parts; i++) {
    const p = order[i];
    if (p === 0 || p === 1) {
      const b = p === 0 ? 3 : 6;
      limb(ctx, b, b + 1, b + 2, 0.15 * PX_PER_M, col(look.pants), rc);
      boot(ctx, b + 2, fx, fy, col(look.boots), rc);
    } else if (p === 2) {
      limb(ctx, 0, 1, -1, 0.31 * PX_PER_M, col(look.shirt), rc);
      if (zombie) {
        // A dark stain on the shirt, placed per zombie.
        const k = 0.45 + (look.bloodSpot || 0) * 0.25;
        ctx.fillStyle = col(look.blood);
        ctx.beginPath();
        ctx.ellipse(J[0] + (J[3] - J[0]) * k + (look.bloodSpot || 0) * 3, J[1] + (J[4] - J[1]) * k, 3.2, 4.2, 0.3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = shade(look.pants, -0.2); ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(J[0] - 5.5, J[1] - 2); ctx.lineTo(J[0] + 5.5, J[1] - 2); ctx.stroke();
      }
    } else if (p === 3 || p === 4) {
      const b = p === 3 ? 9 : 12;
      limb(ctx, b, b + 1, b + 2, 0.095 * PX_PER_M, col(look.skin), rc);
      // Sleeve (zombie) or singlet strap (player) over the shoulder.
      ctx.fillStyle = col(look.shirt);
      ctx.beginPath(); ctx.arc(J[b * 3], J[b * 3 + 1] + 0.5, (zombie ? 0.075 : 0.06) * PX_PER_M, 0, Math.PI * 2); ctx.fill();
    } else if (p === 5) {
      head(ctx, fx, fy, towardCamera, look, rc, zombie, lying);
    } else {
      weapon(ctx, c, rc);
    }
  }
  ctx.lineCap = 'butt';
}

/** Ease from the last drawn pose into the new one over BLEND_SECONDS when the action changes. */
function blend(c) {
  if (!c.mem) c.mem = { last: new Float64Array(JOINTS * 3), from: new Float64Array(JOINTS * 3), key: '', t: 1, has: false };
  const m = c.mem, key = poseKey(c);
  if (m.has && key !== m.key) { m.from.set(m.last); m.t = 0; }
  m.key = key;
  if (m.t < 1 && m.has) {
    m.t = Math.min(1, m.t + (c.dt || 1 / 60) / BLEND_SECONDS);
    const k = m.t * m.t * (3 - 2 * m.t);
    for (let i = 0; i < P.length; i++) P[i] = m.from[i] + (P[i] - m.from[i]) * k;
  }
  m.last.set(P);
  m.has = true;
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

function weapon(ctx, c, rc) {
  const u0 = J[HAND_R * 3], v0 = J[HAND_R * 3 + 1], u1 = J[TIP * 3], v1 = J[TIP * 3 + 1];
  const wide = c.weapon === 'bat', h = c.weaponHead, blade = h && h.shape === 'blade';
  const thick = wide ? 4.6 : c.weapon === 'pipe' ? 4 : blade ? 3.6 : 3.4;
  // A bat narrows to its handle, a blade starts past its grip: draw the main part from there.
  const from = wide ? 0.3 : blade ? 0.36 : 0;
  for (let pass = 0; pass < 2; pass++) {
    ctx.strokeStyle = pass ? c.weaponColour || '#d9b67a' : rc.outline;
    ctx.lineWidth = thick + (pass ? 0 : rc.lw * 2);
    ctx.beginPath();
    ctx.moveTo(u0 + (u1 - u0) * from, v0 + (v1 - v0) * from);
    ctx.lineTo(u1, v1);
    ctx.stroke();
  }
  if (wide || blade) {
    for (let pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = pass ? c.weaponGrip || '#6b4a2e' : rc.outline;
      ctx.lineWidth = (blade ? 3 : 2.2) + (pass ? 0 : rc.lw * 2);
      ctx.beginPath(); ctx.moveTo(u0, v0); ctx.lineTo(u0 + (u1 - u0) * (from + 0.02), v0 + (v1 - v0) * (from + 0.02)); ctx.stroke();
    }
  }
  if (h && !blade) weaponHead(ctx, h, u0, v0, u1, v1, rc);
}

/** The working end of a tool held as a weapon: hammer head, crowbar hook, axe blade, spade. */
function weaponHead(ctx, h, u0, v0, u1, v1, rc) {
  const len = Math.hypot(u1 - u0, v1 - v0) || 1;
  const dx = (u1 - u0) / len, dy = (v1 - v0) / len, nx = -dy, ny = dx;
  const P = (a, b) => [u1 + dx * a + nx * b, v1 + dy * a + ny * b];
  ctx.fillStyle = h.colour; ctx.strokeStyle = rc.outline; ctx.lineWidth = rc.lw;
  const poly = (pts) => { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (const q of pts.slice(1)) ctx.lineTo(q[0], q[1]); ctx.closePath(); ctx.fill(); ctx.stroke(); };
  if (h.shape === 'hammer') poly([P(-2.6, -6), P(2.6, -6), P(2.6, 5), P(-2.6, 5)]);
  else if (h.shape === 'axe') {
    poly([P(-4, -1.5), P(3, -1.5), P(5.5, 9), P(-6.5, 9)]);
    if (h.edge) { ctx.fillStyle = h.edge; poly([P(-6.5, 9), P(5.5, 9), P(5, 7), P(-6, 7)]); }
  } else if (h.shape === 'spade') poly([P(-1, -4.2), P(10, -4.6), P(13, 0), P(10, 4.6), P(-1, 4.2)]);
  else if (h.shape === 'hook') {
    ctx.lineCap = 'round';
    for (let pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = pass ? h.colour : rc.outline;
      ctx.lineWidth = 3.4 + (pass ? 0 : rc.lw * 2);
      const a = P(0, 0), b = P(4, 0), q = P(5, 5);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(b[0], b[1], q[0], q[1]); ctx.stroke();
    }
  }
}

function head(ctx, fx, fy, toward, look, rc, zombie, lying) {
  const u = J[HEAD * 3], v = J[HEAD * 3 + 1] - 2;
  const r = 0.115 * PX_PER_M;
  ctx.fillStyle = col(look.skin);
  ctx.strokeStyle = rc.outline;
  ctx.lineWidth = rc.lw;
  ctx.beginPath(); ctx.arc(u, v, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // Hair covers the back of the head.
  const fu = (fx - fy) * 0.7, fv = (fx + fy) * 0.35;
  ctx.fillStyle = col(look.hair);
  ctx.beginPath(); ctx.arc(u - fu * r * 0.55, v - fv * r * 0.55 - (toward ? 0 : 1), r * (toward ? 0.78 : 0.95), 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = col(look.skin);
  if (toward) { ctx.beginPath(); ctx.arc(u + fu * r * 0.35, v + fv * r * 0.35 + 1, r * 0.72, 0, Math.PI * 2); ctx.fill(); }
  if (zombie) {
    // Untidy hair on top, and dark eyes when it faces the camera.
    ctx.fillStyle = col(look.hair);
    ctx.beginPath(); ctx.ellipse(u - fu * 1.5, v - r * 0.55, r * 0.85, r * 0.42, -0.2 + (look.hairStyle || 0) * 0.3, 0, Math.PI * 2); ctx.fill();
    if (toward) {
      ctx.fillStyle = '#3a1512';
      ctx.beginPath(); ctx.arc(u + fu * r * 0.62 + 1.6, v + fv * r * 0.4, 1.1, 0, Math.PI * 2); ctx.fill();
    }
    return;
  }
  if (lying || !look.hat) return;
  // Wide-brimmed hat.
  const bv = v - r * 0.55;
  ctx.fillStyle = col(look.hat);
  ctx.beginPath(); ctx.ellipse(u, bv, r * 1.75, r * 0.75, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = col(look.hatBand);
  ctx.beginPath(); ctx.ellipse(u, bv - 1.5, r * 0.95, r * 0.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = col(shade(look.hat, 0.08));
  ctx.beginPath();
  ctx.ellipse(u, bv - r * 0.75, r * 0.85, r * 0.45, 0, 0, Math.PI * 2);
  ctx.moveTo(u - r * 0.85, bv - r * 0.75); ctx.lineTo(u - r * 0.95, bv - 1.5); ctx.lineTo(u + r * 0.95, bv - 1.5); ctx.lineTo(u + r * 0.85, bv - r * 0.75);
  ctx.fill();
  ctx.beginPath(); ctx.ellipse(u, bv - r * 0.75, r * 0.85, r * 0.45, 0, Math.PI, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(u - r * 0.95, bv - 1.5); ctx.lineTo(u - r * 0.85, bv - r * 0.75); ctx.moveTo(u + r * 0.95, bv - 1.5); ctx.lineTo(u + r * 0.85, bv - r * 0.75); ctx.stroke();
}
