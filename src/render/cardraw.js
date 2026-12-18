/**
 * Parked cars (Milestone 6): drawn from a small model instead of boxes. The body has wheel arches with the wheels
 * set in them, a bonnet and boot, a cabin with a sloped windscreen and rear window, side windows, door seams, lights,
 * bumpers and a soft shadow; a ute has a tray with sides and a tailgate. Local frame as for all recipes: u along the
 * length (the nose is +u), v across, z up; `face` turns it. Each face is a convex polygon; the visible ones are
 * painted from far to near, and each carries the small shapes that belong on it (arches, wheels, windows, lights).
 */
import { orientPoint, orientFace } from '../world/orient.js';
import { shade } from './color.js';

const HW = 32, HH = 16, ZP = 32;

/**
 * Make the draw function for a car recipe at a facing (the sprite bank calls it with the context at the piece's origin corner).
 * @param {any} def recipe with `car: {body, roof, glass, ute}` and `tiles`
 * @param {string} face S, E, N or W
 * @param {{outline:string, lw:number}} rc
 * @returns {(ctx: CanvasRenderingContext2D) => void}
 */
export function carDrawFn(def, face, rc) {
  const [w, d] = def.tiles, C = def.car;
  const P = (u, v, z) => { const [x, y] = orientPoint(u, v, w, d, face); return [(x - y) * HW, (x + y) * HH - z * ZP]; };
  const seen = (name) => { const s = orientFace(name, face); return s === 'px' || s === 'py'; };
  const kind = (name) => (orientFace(name, face) === 'px' ? -0.2 : 0);
  const depth = (u, v, z) => { const [x, y] = orientPoint(u, v, w, d, face); return x + y + z; };
  /** @type {{key:number, draw:(ctx:CanvasRenderingContext2D)=>void}[]} */
  const items = [];
  const poly = (ctx, pts, fill, line = true) => {
    ctx.beginPath();
    pts.forEach(([u, v, z], i) => { const p = P(u, v, z); if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); });
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    if (line) { ctx.strokeStyle = rc.outline; ctx.lineWidth = rc.lw * 0.8; ctx.lineJoin = 'round'; ctx.stroke(); }
  };
  const disc = (ctx, plane, at, r, fill, n = 16) => {
    const pts = [];
    for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2; pts.push([at[0] + Math.cos(t) * r, plane, at[1] + Math.sin(t) * r]); }
    poly(ctx, pts, fill, false);
  };
  const add = (name, pts, fill, extra) => {
    if (!seen(name)) return;
    const cu = pts.reduce((a, p) => a + p[0], 0) / pts.length, cv = pts.reduce((a, p) => a + p[1], 0) / pts.length, cz = pts.reduce((a, p) => a + p[2], 0) / pts.length;
    items.push({ key: depth(cu, cv, cz), draw: (ctx) => { poly(ctx, pts, fill); if (extra) extra(ctx); } });
  };
  /** Faces of an upright box in the local frame. */
  const box = (u0, v0, z0, u1, v1, z1, col, decor = {}) => {
    add('front', [[u0, v1, z0], [u1, v1, z0], [u1, v1, z1], [u0, v1, z1]], shade(col, kind('front')), decor.front);
    add('back', [[u0, v0, z0], [u1, v0, z0], [u1, v0, z1], [u0, v0, z1]], shade(col, kind('back')), decor.back);
    add('right', [[u1, v0, z0], [u1, v1, z0], [u1, v1, z1], [u1, v0, z1]], shade(col, kind('right')), decor.right);
    add('left', [[u0, v0, z0], [u0, v1, z0], [u0, v1, z1], [u0, v0, z1]], shade(col, kind('left')), decor.left);
    const top = [[u0, v0, z1], [u1, v0, z1], [u1, v1, z1], [u0, v1, z1]];
    const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
    items.push({ key: depth(cu, cv, z1), draw: (ctx) => { poly(ctx, top, shade(col, 0.12)); if (decor.top) decor.top(ctx); } });
  };

  const L = 3.84, V0 = 0.12, V1 = 1.88, U0 = 0.08, ZB = 0.3, ZT = 0.8;
  const wheelU = [0.8, 3.12], glass = C.glass || '#7e9aa5', dark = '#1a1c1e';
  /** The arch, the wheel and its hub on a side face at plane v. */
  const wheel = (ctx, v, u) => { disc(ctx, v, [u, 0.3], 0.39, '#121315'); disc(ctx, v, [u, 0.3], 0.31, '#26292c'); disc(ctx, v, [u, 0.3], 0.15, '#a9aeb0'); disc(ctx, v, [u, 0.3], 0.06, '#4a4e50', 10); };
  const seams = (v) => (ctx) => { ctx.strokeStyle = shade(C.body, -0.3); ctx.lineWidth = rc.lw * 0.6; const a = P(C.seams[0], v, 0.38), b = P(C.seams[0], v, 0.78), c = P(C.seams[1], v, 0.38), e = P(C.seams[1], v, 0.78); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.moveTo(c[0], c[1]); ctx.lineTo(e[0], e[1]); ctx.stroke(); };
  const side = (v) => (ctx) => { for (const u of wheelU) wheel(ctx, v, u); seams(v)(ctx); };
  // Body: wheels and seams on the long sides, lights, grille and plates on the ends, a bright bonnet panel on top.
  box(U0, V0, ZB, U0 + L, V1, ZT, C.body, {
    front: side(V1 + 0.005), back: side(V0 - 0.005),
    right: (ctx) => { for (const v of [0.26, 1.46]) poly(ctx, [[U0 + L, v, 0.56], [U0 + L, v + 0.28, 0.56], [U0 + L, v + 0.28, 0.7], [U0 + L, v, 0.7]], '#f6efc4'); poly(ctx, [[U0 + L, 0.62, 0.5], [U0 + L, 1.38, 0.5], [U0 + L, 1.38, 0.68], [U0 + L, 0.62, 0.68]], '#2a2c2e'); poly(ctx, [[U0 + L, 0.1, 0.3], [U0 + L, 1.9, 0.3], [U0 + L, 1.9, 0.42], [U0 + L, 0.1, 0.42]], '#8f9396'); },
    left: (ctx) => { for (const v of [0.22, 1.5]) poly(ctx, [[U0, v, 0.58], [U0, v + 0.26, 0.58], [U0, v + 0.26, 0.7], [U0, v, 0.7]], '#c0392b'); poly(ctx, [[U0, 0.78, 0.46], [U0, 1.22, 0.46], [U0, 1.22, 0.56], [U0, 0.78, 0.56]], '#e8e8e0'); poly(ctx, [[U0, 0.1, 0.3], [U0, 1.9, 0.3], [U0, 1.9, 0.42], [U0, 0.1, 0.42]], '#8f9396'); },
    top: (ctx) => { poly(ctx, [[U0 + L - 0.9, 0.3, ZT], [U0 + L - 0.1, 0.3, ZT], [U0 + L - 0.1, 1.7, ZT], [U0 + L - 0.9, 1.7, ZT]], shade(C.body, 0.2), false); if (C.ute) poly(ctx, [[U0 + 0.1, 0.24, ZT], [1.7, 0.24, ZT], [1.7, 1.76, ZT], [U0 + 0.1, 1.76, ZT]], shade(C.body, -0.38)); },
  });
  const cab = C.ute ? [1.75, 2.05, 3.0, 3.25] : [0.95, 1.4, 2.5, 2.95];   // base rear, roof rear, roof front, base front (u)
  const ZR = C.ute ? 1.3 : 1.36, V = [0.2, 1.8];
  // Cabin: a trapezoid in side view. Side faces with windows, the slopes, the roof.
  const sideFace = (name, v) => add(name, [[cab[0], v, ZT], [cab[3], v, ZT], [cab[2], v, ZR], [cab[1], v, ZR]], shade(C.roof, kind(name)), (ctx) => {
    const g = 0.07; poly(ctx, [[cab[0] + 0.18, v, ZT + 0.06], [cab[3] - 0.18, v, ZT + 0.06], [cab[2] - 0.08, v, ZR - g], [cab[1] + 0.08, v, ZR - g]], glass);
    const mid = (cab[0] + cab[3]) / 2; ctx.strokeStyle = shade(C.roof, -0.3); ctx.lineWidth = rc.lw * 0.7; const a = P(mid, v, ZT + 0.06), b = P(mid, v, ZR - g); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
  });
  sideFace('front', V[1]); sideFace('back', V[0]);
  add('right', [[cab[3], V[0], ZT], [cab[3], V[1], ZT], [cab[2], V[1], ZR], [cab[2], V[0], ZR]], glass, (ctx) => { const a = P(cab[3] - 0.05, 0.9, ZT + 0.14), b = P(cab[2] - 0.05, 0.62, ZR - 0.06); ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = rc.lw; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); });
  add('left', [[cab[0], V[0], ZT], [cab[0], V[1], ZT], [cab[1], V[1], ZR], [cab[1], V[0], ZR]], C.ute ? shade(C.roof, -0.1) : glass);
  items.push({ key: depth((cab[1] + cab[2]) / 2, 1, ZR), draw: (ctx) => poly(ctx, [[cab[1], V[0], ZR], [cab[2], V[0], ZR], [cab[2], V[1], ZR], [cab[1], V[1], ZR]], shade(C.roof, 0.14)) });
  if (C.ute) {
    // The tray: low sides and a tailgate standing on the floor.
    box(U0, V0, ZT, 1.7, 0.2, 1.06, C.body); box(U0, 1.8, ZT, 1.7, V1, 1.06, C.body); box(U0, 0.2, ZT, 0.18, 1.8, 1.06, C.body);
  }
  // Soft shadow first, then the faces from far to near.
  const shadowKey = -1e9;
  items.push({ key: shadowKey, draw: (ctx) => {
    const c = P(w / 2, d / 2, 0), r = 2.5 * HW;
    ctx.save(); ctx.translate(c[0], c[1] + 4); ctx.scale(1, 0.5);
    const g = ctx.createRadialGradient(0, 0, 8, 0, 0, r * 0.95); g.addColorStop(0, 'rgba(10,8,6,0.34)'); g.addColorStop(1, 'rgba(10,8,6,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r * 0.95, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  } });
  items.sort((a, b) => a.key - b.key);
  return (ctx) => { for (const it of items) it.draw(ctx); void dark; };
}
