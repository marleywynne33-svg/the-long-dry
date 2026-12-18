/**
 * Barricades drawn over a window or door (reference 26): planks nailed across (a different slant each, cracked and hanging as
 * they take damage), a sheet of corrugated metal, a taped tarp, and splinters on the ground where planks have fallen. Drawn as
 * part of the wall or door they are on, so they fade with it and sort with it. A barricade on the far face is seen through the
 * opening only.
 */
import { shade } from './color.js';
import { edgeCentre } from '../world/bars.js';
import { hash2 } from '../core/random.js';

const HW = 32, HH = 16, ZP = 32;
const WOOD = '#b0854f', WOOD_DARK = '#8a643a', METAL = '#9aa5ab', TARP = '#4f739d';
const NORMALS = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] };

function pt(ctx, x, y, z, first) {
  const u = (x - y) * HW, v = (x + y) * HH - z * ZP;
  if (first) ctx.moveTo(u, v); else ctx.lineTo(u, v);
}

/**
 * Draw what is nailed over a door or window.
 * @param {CanvasRenderingContext2D} ctx world px
 * @param {any} b the door or window record (b.bar, b.splinters)
 * @param {{outline:string, lw:number, barricadeCfg?:any}} rc
 * @param {{sill:number, head:number, wall:number}} geom opening heights and half the wall's thickness
 * @returns {void}
 */
export function drawBar(ctx, b, rc, geom) {
  const bar = b.bar, c = edgeCentre(b);
  const t = b.side === 'N' ? [1, 0] : [0, 1];
  if (b.splinters) splinters(ctx, b, c, t, bar ? NORMALS[bar.face] : farSide(b, c), rc);
  if (!bar || b.broken) return;
  const n = NORMALS[bar.face], off = geom.wall + 0.035;
  const visible = n[0] + n[1] > 0;
  const at = (s, z) => [c.x + t[0] * s + n[0] * off, c.y + t[1] * s + n[1] * off, z];
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // The wall fades when you stand behind it; what is nailed to it must stay readable.
  const a0 = ctx.globalAlpha;
  if (visible) ctx.globalAlpha = Math.max(a0, 0.8);
  if (!visible) {
    // Seen from the other side, through the opening: clip to it and dim.
    ctx.beginPath();
    const o = (s, z) => pt(ctx, c.x + t[0] * s, c.y + t[1] * s, z, false);
    pt(ctx, c.x - t[0] * 0.46, c.y - t[1] * 0.46, geom.sill, true); o(0.46, geom.sill); o(0.46, geom.head); o(-0.46, geom.head);
    ctx.closePath(); ctx.clip();
    ctx.globalAlpha = a0 < 0.99 ? 0.96 : 0.82;
  }
  if (bar.tarp) tarp(ctx, at, geom, rc, visible);
  for (const p of bar.pieces) {
    if (p.k === 'metal') metal(ctx, at, geom, p, rc, visible);
    else plank(ctx, at, geom, p, b, rc, visible);
  }
  ctx.restore();
}

/** A quad from four [x, y, z] points. */
function quad(ctx, a, b, c, d) {
  ctx.beginPath(); pt(ctx, a[0], a[1], a[2], true); pt(ctx, b[0], b[1], b[2], false); pt(ctx, c[0], c[1], c[2], false); pt(ctx, d[0], d[1], d[2], false); ctx.closePath();
}

function plank(ctx, at, geom, p, b, rc, visible) {
  const door = !!b.kind, slots = (rc.barricadeCfg || {}).slots || { window: [0.45, 0.68, 0.22, 0.9], door: [0.5, 0.74, 0.26] };
  const list = door ? slots.door : slots.window;
  const lo = door ? 0.2 : geom.sill + 0.03, hi = door ? geom.head - 0.15 : geom.head - 0.03;
  const frac = list[p.slot % list.length], zc = lo + (hi - lo) * frac;
  const tilt = (p.slot % 2 ? -1 : 1) * 0.06 * (door ? 0.8 : 1), half = 0.15 / 2;
  const hp = p.hp / p.max, cracked = hp < ((rc.barricadeCfg || {}).crackedBelow || 0.45);
  // A badly cracked plank hangs by one end.
  const hang = cracked ? (hp < 0.2 ? 0.34 : 0.14) : 0, L = 0.63;
  const zl = zc + tilt - (cracked ? hang : 0), zr = zc - tilt;
  const A = at(-L, zl - half), B = at(-L, zl + half), C = at(L, zr + half), D = at(L, zr - half);
  const col = visible ? WOOD : shade(WOOD, -0.25);
  ctx.fillStyle = col; quad(ctx, A, B, C, D); ctx.fill();
  ctx.strokeStyle = rc.outline; ctx.lineWidth = rc.lw * 0.9; ctx.stroke();
  // Grain and a lighter top edge.
  ctx.strokeStyle = shade(col, 0.18); ctx.lineWidth = 1;
  ctx.beginPath(); pt(ctx, B[0], B[1], B[2] - 0.02, true); pt(ctx, C[0], C[1], C[2] - 0.02, false); ctx.stroke();
  ctx.strokeStyle = shade(col, -0.2);
  ctx.beginPath(); pt(ctx, (A[0] + D[0]) / 2, (A[1] + D[1]) / 2, (A[2] + D[2]) / 2, true); pt(ctx, (B[0] + C[0]) / 2, (B[1] + C[1]) / 2, (B[2] + C[2]) / 2 - 0.0, false); ctx.stroke();
  // Nails.
  ctx.fillStyle = '#2b2620';
  for (const s of [-0.5, 0.5]) {
    const z = zc + tilt * (s < 0 ? 1 : -1) - (s < 0 && cracked ? hang * 0.4 : 0), q = at(s, z);
    ctx.beginPath(); ctx.arc((q[0] - q[1]) * HW, (q[0] + q[1]) * HH - q[2] * ZP, 1.6, 0, Math.PI * 2); ctx.fill();
  }
  if (cracked) {
    ctx.strokeStyle = '#2b2620'; ctx.lineWidth = 1.2;
    const m = at(-0.1, zc + tilt * 0.2);
    ctx.beginPath(); pt(ctx, m[0], m[1], m[2] + half, true);
    const m2 = at(0.0, zc), m3 = at(-0.05, zc - half * 0.3), m4 = at(0.06, zc - half);
    pt(ctx, m2[0], m2[1], m2[2] + half * 0.2, false); pt(ctx, m3[0], m3[1], m3[2], false); pt(ctx, m4[0], m4[1], m4[2], false);
    ctx.stroke();
  }
}

function metal(ctx, at, geom, p, rc, visible) {
  const hp = p.hp / p.max, L = 0.55, z0 = geom.sill + 0.0, z1 = geom.head;
  const A = at(-L, z0), B = at(-L, z1), C = at(L, z1), D = at(L, z0);
  ctx.fillStyle = visible ? METAL : shade(METAL, -0.25); quad(ctx, A, B, C, D); ctx.fill();
  ctx.strokeStyle = rc.outline; ctx.lineWidth = rc.lw; ctx.stroke();
  // Corrugation.
  ctx.strokeStyle = shade(METAL, -0.22); ctx.lineWidth = 1;
  for (let i = 1; i < 10; i++) {
    const s = -L + (2 * L * i) / 10, a = at(s, z0 + 0.03), c = at(s, z1 - 0.03);
    ctx.beginPath(); pt(ctx, a[0], a[1], a[2], true); pt(ctx, c[0], c[1], c[2], false); ctx.stroke();
  }
  ctx.fillStyle = '#2b2620';
  for (const [s, z] of [[-L + 0.07, z1 - 0.08], [L - 0.07, z1 - 0.08], [-L + 0.07, z0 + 0.08], [L - 0.07, z0 + 0.08]]) {
    const q = at(s, z); ctx.beginPath(); ctx.arc((q[0] - q[1]) * HW, (q[0] + q[1]) * HH - q[2] * ZP, 1.7, 0, Math.PI * 2); ctx.fill();
  }
  if (hp < 0.6) {
    // Dents and a buckled corner.
    ctx.fillStyle = 'rgba(40,40,44,0.35)';
    const d = at(0.15, (z0 + z1) / 2 - 0.1), e = at(0.38, (z0 + z1) / 2 + 0.2), f = at(0.2, (z0 + z1) / 2 + 0.28);
    ctx.beginPath(); pt(ctx, d[0], d[1], d[2], true); pt(ctx, e[0], e[1], e[2], false); pt(ctx, f[0], f[1], f[2], false); ctx.closePath(); ctx.fill();
  }
}

function tarp(ctx, at, geom, rc, visible) {
  const L = 0.5, z0 = geom.sill - 0.02, z1 = geom.head + 0.02;
  const A = at(-L, z0 + 0.04), B = at(-L, z1), C = at(L, z1 - 0.02), D = at(L, z0 + 0.1);
  ctx.globalAlpha *= 0.94;
  ctx.fillStyle = visible ? TARP : shade(TARP, -0.2); quad(ctx, A, B, C, D); ctx.fill();
  ctx.strokeStyle = rc.outline; ctx.lineWidth = rc.lw * 0.8; ctx.stroke();
  ctx.strokeStyle = shade(TARP, -0.3); ctx.lineWidth = 1;
  for (const k of [0.3, 0.55, 0.78]) { const a = at(-L + k, z1 - 0.05), c = at(-L + k + 0.06, z0 + 0.12); ctx.beginPath(); pt(ctx, a[0], a[1], a[2], true); pt(ctx, c[0], c[1], c[2], false); ctx.stroke(); }
  // Silver tape at the top corners.
  ctx.fillStyle = '#c9ced1';
  for (const s of [-L, L - 0.16]) { const a = at(s, z1 + 0.01), b = at(s + 0.16, z1 + 0.01), c = at(s + 0.16, z1 - 0.12), d = at(s, z1 - 0.12); quad(ctx, a, b, c, d); ctx.fill(); ctx.stroke(); }
  ctx.globalAlpha /= 0.94;
}

/** Which side the splinters lie on when nothing is nailed up any more: the side facing the camera. */
function farSide(b) { return b.side === 'N' ? NORMALS.S : NORMALS.E; }

function splinters(ctx, b, c, t, n, rc) {
  const count = Math.min(14, b.splinters);
  ctx.fillStyle = WOOD_DARK; ctx.strokeStyle = rc.outline; ctx.lineWidth = 0.7;
  for (let i = 0; i < count; i++) {
    const h1 = hash2(b.x * 31 + i, b.y * 17 + (b.side === 'N' ? 1 : 2), 77) / 4294967296, h2 = hash2(i, b.x + b.y, 78) / 4294967296, h3 = hash2(i, b.x - b.y, 79) / 4294967296;
    const s = (h1 - 0.5) * 1.3, d = 0.2 + h2 * 0.8, ang = h3 * Math.PI;
    const cx = c.x + t[0] * s + n[0] * d, cy = c.y + t[1] * s + n[1] * d;
    const dx = Math.cos(ang) * 0.09, dy = Math.sin(ang) * 0.09, wx = -Math.sin(ang) * 0.02, wy = Math.cos(ang) * 0.02;
    ctx.beginPath();
    pt(ctx, cx - dx + wx, cy - dy + wy, 0, true); pt(ctx, cx + dx + wx, cy + dy + wy, 0, false); pt(ctx, cx + dx - wx, cy + dy - wy, 0, false); pt(ctx, cx - dx - wx, cy - dy - wy, 0, false);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
}
