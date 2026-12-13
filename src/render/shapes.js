/**
 * Drawing primitives in world px (the context is already scaled by the camera).
 * Shading convention from the style sheet: top faces lightest, +y faces mid, +x faces darkest.
 */
import { shade } from './color.js';

const HW = 32, HH = 16, ZP = 32;
const SQ2 = Math.SQRT2;

/** Shade amounts for the three visible faces of a box. */
export const FACE_SHADE = Object.freeze({ top: 0.12, py: 0, px: -0.2 });

/**
 * Begin a path from 3D points given as a flat array [x,y,z, x,y,z, ...].
 * @param {CanvasRenderingContext2D} ctx
 * @param {number[]} p
 * @returns {void}
 */
export function pathWorld(ctx, p) {
  ctx.beginPath();
  for (let i = 0; i < p.length; i += 3) {
    const u = (p[i] - p[i + 1]) * HW, v = (p[i] + p[i + 1]) * HH - p[i + 2] * ZP;
    if (i === 0) ctx.moveTo(u, v); else ctx.lineTo(u, v);
  }
  ctx.closePath();
}

function quad(ctx, ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz) {
  ctx.beginPath();
  ctx.moveTo((ax - ay) * HW, (ax + ay) * HH - az * ZP);
  ctx.lineTo((bx - by) * HW, (bx + by) * HH - bz * ZP);
  ctx.lineTo((cx - cy) * HW, (cx + cy) * HH - cz * ZP);
  ctx.lineTo((dx - dy) * HW, (dx + dy) * HH - dz * ZP);
  ctx.closePath();
}

/**
 * Fill one face of a box: 'top', 'py' (+y side) or 'px' (+x side).
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x0
 * @param {number} y0
 * @param {number} z0
 * @param {number} x1
 * @param {number} y1
 * @param {number} z1
 * @param {'top'|'py'|'px'} face
 * @returns {void}
 */
export function facePath(ctx, x0, y0, z0, x1, y1, z1, face) {
  if (face === 'top') quad(ctx, x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1);
  else if (face === 'py') quad(ctx, x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0);
  else quad(ctx, x1, y0, z1, x1, y1, z1, x1, y1, z0, x1, y0, z0);
}

/**
 * Draw a shaded, outlined box.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x0
 * @param {number} y0
 * @param {number} z0
 * @param {number} x1
 * @param {number} y1
 * @param {number} z1
 * @param {string} color base colour (used on the +y face)
 * @param {string|null} outline outline colour, or null for none
 * @param {number} lw line width in world px
 * @returns {void}
 */
export function drawBox(ctx, x0, y0, z0, x1, y1, z1, color, outline, lw) {
  if (z1 - z0 > 1e-4) {
    ctx.fillStyle = color;
    facePath(ctx, x0, y0, z0, x1, y1, z1, 'py'); ctx.fill();
    ctx.fillStyle = shade(color, FACE_SHADE.px);
    facePath(ctx, x0, y0, z0, x1, y1, z1, 'px'); ctx.fill();
  }
  ctx.fillStyle = shade(color, FACE_SHADE.top);
  facePath(ctx, x0, y0, z0, x1, y1, z1, 'top'); ctx.fill();
  if (outline) strokeBox(ctx, x0, y0, z0, x1, y1, z1, outline, lw);
}

/**
 * Outline a box: its silhouette plus the three edges meeting at the nearest corner.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x0
 * @param {number} y0
 * @param {number} z0
 * @param {number} x1
 * @param {number} y1
 * @param {number} z1
 * @param {string} outline
 * @param {number} lw
 * @returns {void}
 */
export function strokeBox(ctx, x0, y0, z0, x1, y1, z1, outline, lw) {
  const au = (x0 - y0) * HW, av = (x0 + y0) * HH - z1 * ZP;
  const bu = (x1 - y0) * HW, bv = (x1 + y0) * HH - z1 * ZP;
  const cv = (x1 + y0) * HH - z0 * ZP;
  const du = (x1 - y1) * HW, dv = (x1 + y1) * HH - z0 * ZP;
  const eu = (x0 - y1) * HW, ev = (x0 + y1) * HH - z0 * ZP;
  const fv = (x0 + y1) * HH - z1 * ZP;
  const nv = (x1 + y1) * HH - z1 * ZP;
  ctx.strokeStyle = outline;
  ctx.lineWidth = lw;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(au, av); ctx.lineTo(bu, bv); ctx.lineTo(bu, cv); ctx.lineTo(du, dv);
  ctx.lineTo(eu, ev); ctx.lineTo(eu, fv); ctx.closePath();
  ctx.moveTo(eu, fv); ctx.lineTo(du, nv); ctx.lineTo(bu, bv);
  ctx.moveTo(du, nv); ctx.lineTo(du, dv);
  ctx.stroke();
}

/**
 * Draw an upright cylinder (tanks, drums, posts, trunks).
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx
 * @param {number} cy
 * @param {number} r metres
 * @param {number} z0
 * @param {number} z1
 * @param {string} color
 * @param {string|null} outline
 * @param {number} lw
 * @returns {void}
 */
export function drawCylinder(ctx, cx, cy, r, z0, z1, color, outline, lw) {
  const u = (cx - cy) * HW, vb = (cx + cy) * HH - z0 * ZP, vt = (cx + cy) * HH - z1 * ZP;
  const rx = r * HW * SQ2, ry = r * HH * SQ2;
  const g = ctx.createLinearGradient(u - rx, 0, u + rx, 0);
  g.addColorStop(0, shade(color, 0.08));
  g.addColorStop(0.45, color);
  g.addColorStop(1, shade(color, -0.28));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(u - rx, vt);
  ctx.lineTo(u - rx, vb);
  ctx.ellipse(u, vb, rx, ry, 0, Math.PI, 0, true);
  ctx.lineTo(u + rx, vt);
  ctx.closePath();
  ctx.fill();
  if (outline) { ctx.strokeStyle = outline; ctx.lineWidth = lw; ctx.stroke(); }
  ctx.fillStyle = shade(color, FACE_SHADE.top);
  ctx.beginPath();
  ctx.ellipse(u, vt, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  if (outline) ctx.stroke();
}

/**
 * Filled ellipse lying flat on the ground (shadows, rugs, puddles).
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx
 * @param {number} cy
 * @param {number} z
 * @param {number} rx metres along x
 * @param {number} ry metres along y
 * @returns {void}
 */
export function groundEllipsePath(ctx, cx, cy, z, rx, ry) {
  // A world ellipse aligned to x/y projects to a rotated ellipse; trace it as a polygon.
  ctx.beginPath();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry;
    const pu = (x - y) * HW, pv = (x + y) * HH - z * ZP;
    if (i === 0) ctx.moveTo(pu, pv); else ctx.lineTo(pu, pv);
  }
  ctx.closePath();
}

/**
 * Brightness factor for a surface with normal (nx,ny,nz), lit from the upper left of the screen.
 * @param {number} nx
 * @param {number} ny
 * @param {number} nz
 * @returns {number} shade amount for color.shade (-0.3..0.15)
 */
export function planeShade(nx, ny, nz) {
  const l = Math.hypot(nx, ny, nz) || 1;
  const L = [-0.45, 0.35, 0.82];
  const d = (nx * L[0] + ny * L[1] + nz * L[2]) / l;
  return -0.3 + 0.45 * Math.max(0, d);
}
