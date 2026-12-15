/**
 * Furniture pictures from the recipes in data/furniture.json: boxes and cylinders in local metres,
 * turned to the placement's facing, drawn back to front, with decals (drawers, knobs, hotplates)
 * on the faces the camera can see. The picture is drawn around the placement's origin corner.
 */
import { orientBox, orientPoint, orientFace } from '../world/orient.js';
import { drawBox, drawCylinder, strokeBox } from './shapes.js';
import { DepthSorter } from './depthsort.js';
import { boxRect } from './iso.js';
import { carDrawFn } from './cardraw.js';

const HW = 32, HH = 16, ZP = 32;
const sorter = new DepthSorter(32);
const rectTmp = [0, 0, 0, 0];

/**
 * Sprite ID for a placed piece of furniture.
 * @param {any} f furniture record
 * @returns {string}
 */
export function furnitureSpriteId(f) {
  return 'furniture:' + f.type + ':' + f.face;
}

/**
 * Bounding box of a recipe after turning, local to the origin corner: [x0,y0,z0,x1,y1,z1].
 * @param {any} def
 * @param {string} face
 * @returns {number[]}
 */
export function recipeBounds(def, face) {
  const [w, d] = def.tiles;
  const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const p of def.parts) {
    let ob;
    if (p.box) ob = orientBox(p.box, w, d, face);
    else {
      const [cu, cv, r, z0, z1] = p.cyl;
      const [x, y] = orientPoint(cu, cv, w, d, face);
      ob = [x - r, y - r, z0, x + r, y + r, z1];
    }
    for (let i = 0; i < 3; i++) { b[i] = Math.min(b[i], ob[i]); b[i + 3] = Math.max(b[i + 3], ob[i + 3]); }
  }
  return b;
}

/**
 * Sort box for a placed piece: its recipe bounds pulled in slightly, so furniture standing
 * against a wall never intersects the wall's box.
 * @param {any} f furniture record
 * @param {number} inset metres
 * @returns {number[]}
 */
export function furnitureSortBox(f, inset) {
  const b = recipeBounds(f.def, f.face);
  const sx = Math.min(inset, (b[3] - b[0]) / 4), sy = Math.min(inset, (b[4] - b[1]) / 4);
  return [f.x + b[0] + sx, f.y + b[1] + sy, b[2], f.x + b[3] - sx, f.y + b[4] - sy, Math.max(b[5], b[2] + 0.01)];
}

function local3(def, face, u, v, z) {
  const [w, d] = def.tiles;
  const [x, y] = orientPoint(u, v, w, d, face);
  return [(x - y) * HW, (x + y) * HH - z * ZP];
}

/** Point on a part's local face at (along, z). */
function facePoint(def, face, box, which, along, z) {
  if (which === 'front') return local3(def, face, along, box[4], z);
  if (which === 'back') return local3(def, face, along, box[1], z);
  if (which === 'left') return local3(def, face, box[0], along, z);
  return local3(def, face, box[3], along, z);
}

function drawDecal(ctx, def, face, box, dc, rc) {
  ctx.fillStyle = dc.c;
  ctx.strokeStyle = dc.c;
  if (dc.type === 'topRect' || dc.type === 'topEllipse') {
    ctx.beginPath();
    if (dc.type === 'topRect') {
      const [u0, v0, u1, v1] = dc.rect;
      const pts = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
      pts.forEach(([u, v], i) => { const p = local3(def, face, u, v, dc.z); if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); });
    } else {
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const p = local3(def, face, dc.at[0] + Math.cos(a) * dc.r[0], dc.at[1] + Math.sin(a) * dc.r[1], dc.z);
        if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]);
      }
    }
    ctx.closePath();
    ctx.fill();
    return;
  }
  const seen = orientFace(dc.face, face);
  if (seen !== 'px' && seen !== 'py') return;
  if (dc.type === 'faceText') {
    // Lettering on a face: {at: [along, z] of the text's middle, text, size (letter height, m), c, spacing (px at 100x)}.
    // The face's own axes (along it, and up) are mapped onto the screen, so the letters follow the wall.
    const A = facePoint(def, face, box, dc.face, dc.at[0], dc.at[1]);
    const B = facePoint(def, face, box, dc.face, dc.at[0] + 1, dc.at[1]);
    const C = facePoint(def, face, box, dc.face, dc.at[0], dc.at[1] + 1);
    ctx.save();
    ctx.transform(B[0] - A[0], B[1] - A[1], C[0] - A[0], C[1] - A[1], A[0], A[1]);
    ctx.scale(0.01, -0.01);
    ctx.font = '700 ' + Math.round(dc.size * 100) + 'px "Segoe UI", "Noto Sans", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if ('letterSpacing' in ctx) ctx.letterSpacing = (dc.spacing ?? 6) + 'px';
    ctx.fillStyle = dc.c;
    ctx.fillText(dc.text, 0, 0);
    ctx.restore();
    return;
  }
  ctx.beginPath();
  if (dc.type === 'faceRect') {
    const [a0, z0, a1, z1] = dc.rect;
    [[a0, z0], [a1, z0], [a1, z1], [a0, z1]].forEach(([a, z], i) => { const p = facePoint(def, face, box, dc.face, a, z); if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); });
    ctx.closePath();
    ctx.fill();
  } else if (dc.type === 'faceLine') {
    const a = facePoint(def, face, box, dc.face, dc.from[0], dc.from[1]), b = facePoint(def, face, box, dc.face, dc.to[0], dc.to[1]);
    ctx.lineWidth = dc.w || 1;
    ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
    ctx.stroke();
  } else if (dc.type === 'faceCircle') {
    for (let i = 0; i < 16; i++) {
      const t = (i / 16) * Math.PI * 2;
      const p = facePoint(def, face, box, dc.face, dc.at[0] + Math.cos(t) * dc.r, dc.at[1] + Math.sin(t) * dc.r);
      if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rc.outline;
    ctx.lineWidth = rc.lw * 0.6;
    ctx.stroke();
  }
}

/**
 * Make the draw function for a recipe at a facing. The function paints around (0,0) = origin corner.
 * @param {any} def
 * @param {string} face
 * @param {{outline: string, lw: number}} rc
 * @returns {(ctx: CanvasRenderingContext2D) => void}
 */
export function furnitureDrawFn(def, face, rc) {
  if (def.car) return carDrawFn(def, face, rc);
  const [w, d] = def.tiles;
  const boxes = def.parts.map((p) => {
    if (p.box) return orientBox(p.box, w, d, face);
    const [cu, cv, r, z0, z1] = p.cyl;
    const [x, y] = orientPoint(cu, cv, w, d, face);
    return [x - r, y - r, z0, x + r, y + r, z1];
  });
  sorter.reset();
  for (const b of boxes) {
    boxRect(b[0], b[1], b[2], b[3], b[4], b[5], rectTmp, 0);
    sorter.add(b[0], b[1], b[2], b[3], b[4], b[5], rectTmp[0], rectTmp[1], rectTmp[2], rectTmp[3]);
  }
  const order = Array.from(sorter.sort());
  return (ctx) => {
    for (const i of order) {
      const p = def.parts[i], b = boxes[i];
      if (p.cyl) {
        const [cu, cv, r, z0, z1] = p.cyl;
        const [x, y] = orientPoint(cu, cv, w, d, face);
        drawCylinder(ctx, x, y, r, z0, z1, p.c, rc.outline, rc.lw * 0.8);
      } else {
        drawBox(ctx, b[0], b[1], b[2], b[3], b[4], b[5], p.c, null, rc.lw);
      }
      for (const dc of p.decals || []) drawDecal(ctx, def, face, p.box || [0, 0, 0, 0, 0, 0], dc, rc);
      if (!p.cyl) strokeBox(ctx, b[0], b[1], b[2], b[3], b[4], b[5], rc.outline, (b[5] - b[2] < 0.05 ? 0.6 : 0.9) * rc.lw);
    }
  };
}
