/**
 * Drawing kit for item icons. Every icon is drawn in a 32 x 32 box with the game's dark outline and
 * flat colours with a little light from the upper left, so they sit with the rest of the art.
 * Shared shapes (tins, bottles, boxes, jars, sticks) take colours and a mark so that look-alikes
 * differ in silhouette as well as colour.
 */

export const OUTLINE = '#2b2620';
const LW = 1.3;

/**
 * Wrap a canvas context with outlined primitives in icon units.
 * @param {CanvasRenderingContext2D} ctx already scaled so 1 unit = 1/32 of the icon
 * @returns {any}
 */
export function createKit(ctx) {
  const k = {
    ctx,
    /** Fill and outline the current path. */
    paint(fill, lw = LW) {
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (lw) { ctx.lineWidth = lw; ctx.strokeStyle = OUTLINE; ctx.lineJoin = 'round'; ctx.stroke(); }
    },
    rect(x, y, w, h, fill, r = 0, lw = LW) {
      ctx.beginPath();
      if (r) roundRect(ctx, x, y, w, h, r); else ctx.rect(x, y, w, h);
      k.paint(fill, lw);
    },
    poly(pts, fill, lw = LW) {
      ctx.beginPath();
      ctx.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
      ctx.closePath();
      k.paint(fill, lw);
    },
    circle(x, y, r, fill, lw = LW) {
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); k.paint(fill, lw);
    },
    ellipse(x, y, rx, ry, fill, rot = 0, lw = LW) {
      ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); k.paint(fill, lw);
    },
    /** A thick outlined stroke (handles, blades, rods). */
    stick(x1, y1, x2, y2, w, fill, cap = 'round') {
      ctx.lineCap = /** @type {CanvasLineCap} */ (cap);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = w + LW * 2; ctx.stroke();
      ctx.strokeStyle = fill; ctx.lineWidth = w; ctx.stroke();
      ctx.lineCap = 'butt';
    },
    /** A thin line with no outline (details, writing, grain). */
    line(x1, y1, x2, y2, colour, w = 1, cap = 'round') {
      ctx.lineCap = /** @type {CanvasLineCap} */ (cap);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
      ctx.strokeStyle = colour; ctx.lineWidth = w; ctx.stroke();
      ctx.lineCap = 'butt';
    },
    /** A path given as an SVG-like list of commands, filled and outlined. */
    path(fn, fill, lw = LW) { ctx.beginPath(); fn(ctx); k.paint(fill, lw); },
    /** A soft highlight (no outline). */
    shine(x, y, w, h, a = 0.35) {
      ctx.fillStyle = 'rgba(255,255,255,' + a + ')';
      ctx.beginPath(); roundRect(ctx, x, y, w, h, Math.min(w, h) / 2); ctx.fill();
    },
    dot(x, y, r, colour) { ctx.fillStyle = colour; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); },
    /** A filled shape with no outline. */
    flat(pts, colour) {
      ctx.fillStyle = colour; ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
      ctx.closePath(); ctx.fill();
    },
    /** Clip further drawing to a rectangle while fn runs. */
    clip(x, y, w, h, fn) { ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); fn(); ctx.restore(); },
  };
  return k;
}

/**
 * Rounded rectangle path.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} r
 * @returns {void}
 */
export function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * A food tin standing upright: silver rim and lid, a coloured label with a picture on it.
 * @param {any} k kit
 * @param {{label:string, band?:string, mark?:(k:any)=>void, open?:boolean, w?:number, h?:number}} o
 * @returns {void}
 */
export function tin(k, o) {
  const w = o.w || 15, h = o.h || 19, x = 16 - w / 2, y = 29 - h;
  k.rect(x, y, w, h, '#b9bdc2');
  k.rect(x, y + 3, w, h - 6, o.label, 0, 0);
  if (o.band) k.rect(x, y + h - 7, w, 3, o.band, 0, 0);
  k.rect(x, y, w, h, null);
  k.line(x + 0.6, y + 3, x + w - 0.6, y + 3, OUTLINE, 0.8);
  k.line(x + 0.6, y + h - 3, x + w - 0.6, y + h - 3, OUTLINE, 0.8);
  k.ellipse(16, y, w / 2, 2.6, o.open ? '#6b6e72' : '#d6d9dd');
  if (!o.open) k.ellipse(16, y, w / 2 - 2.2, 1.4, null, 0, 0.7);
  if (o.mark) o.mark(k);
  k.shine(x + 1.6, y + 4, 2, h - 8, 0.28);
}

/**
 * A bottle. shape: pet (ridged plastic), tall (glass), stubby (short neck beer), soft (waisted), small.
 * @param {any} k
 * @param {{glass:string, liquid?:string, level?:number, cap:string, label?:string, shape:string}} o
 * @returns {void}
 */
export function bottle(k, o) {
  const S = {
    pet:    { bx: 10.5, bw: 11, by: 11, bh: 18, nx: 13.5, nw: 5, ny: 5, cap: 3 },
    tall:   { bx: 10.5, bw: 11, by: 13, bh: 16, nx: 14.2, nw: 3.6, ny: 3, cap: 3 },
    stubby: { bx: 10, bw: 12, by: 14, bh: 15, nx: 14, nw: 4, ny: 6.5, cap: 2.5 },
    soft:   { bx: 11, bw: 10, by: 10, bh: 19, nx: 14, nw: 4, ny: 4.5, cap: 3 },
    small:  { bx: 11, bw: 10, by: 15, bh: 14, nx: 14, nw: 4, ny: 10, cap: 3 },
  }[o.shape];
  const { bx, bw, by, bh, nx, nw, ny } = S;
  k.path((c) => {
    c.moveTo(nx, ny + S.cap); c.lineTo(nx, by - 2.5);
    c.quadraticCurveTo(bx, by - 1, bx, by + 2);
    if (o.shape === 'soft') { c.lineTo(bx, by + 6); c.quadraticCurveTo(bx + 1.6, by + 9, bx, by + 12); }
    c.lineTo(bx, by + bh - 1.5); c.quadraticCurveTo(bx, by + bh, bx + 1.5, by + bh);
    c.lineTo(bx + bw - 1.5, by + bh); c.quadraticCurveTo(bx + bw, by + bh, bx + bw, by + bh - 1.5);
    if (o.shape === 'soft') { c.lineTo(bx + bw, by + 12); c.quadraticCurveTo(bx + bw - 1.6, by + 9, bx + bw, by + 6); }
    c.lineTo(bx + bw, by + 2); c.quadraticCurveTo(bx + bw, by - 1, nx + nw, by - 2.5);
    c.lineTo(nx + nw, ny + S.cap); c.closePath();
  }, o.glass);
  if (o.liquid && o.level) {
    const top = by + bh - (bh - 1) * o.level;
    k.clip(bx + 0.7, top, bw - 1.4, by + bh - top - 0.7, () => k.rect(bx, top, bw, by + bh - top, o.liquid, 0, 0));
    k.line(bx + 0.8, top, bx + bw - 0.8, top, 'rgba(255,255,255,0.35)', 0.7);
  }
  if (o.shape === 'pet') for (let i = 0; i < 3; i++) k.line(bx + 0.8, by + 3 + i * 1.6, bx + bw - 0.8, by + 3 + i * 1.6, 'rgba(255,255,255,0.45)', 0.6);
  if (o.label) k.rect(bx, by + bh * 0.42, bw, bh * 0.36, o.label);
  k.rect(nx - 0.4, ny, nw + 0.8, S.cap, o.cap, 0.6);
  k.shine(bx + 1.4, by + 1, 1.6, bh - 4, 0.3);
}

/**
 * A box seen slightly from above: front face plus a lighter top.
 * @param {any} k
 * @param {number} x
 * @param {number} y top-left of the front face
 * @param {number} w
 * @param {number} h
 * @param {string} front
 * @param {string} top
 * @param {number} [d] depth of the top face
 * @returns {void}
 */
export function box(k, x, y, w, h, front, top, d = 4) {
  k.poly([x, y, x + d, y - d, x + w + d, y - d, x + w + d, y + h - d, x + w, y + h, x + w, y], shade(front, -0.18));
  k.poly([x, y, x + d, y - d, x + w + d, y - d, x + w, y], top);
  k.rect(x, y, w, h, front);
}

/**
 * A jar with a lid.
 * @param {any} k
 * @param {{contents:string, lid:string, label?:string, w?:number}} o
 * @returns {void}
 */
export function jar(k, o) {
  const w = o.w || 14, x = 16 - w / 2;
  k.rect(x, 11, w, 18, o.contents, 2.5);
  if (o.label) k.rect(x, 16, w, 8, o.label);
  k.rect(x - 0.6, 7, w + 1.2, 5, o.lid, 1);
  k.line(x + 1, 9.5, x + w - 1, 9.5, 'rgba(0,0,0,0.25)', 0.8);
  k.shine(x + 1.4, 12.5, 1.8, 13, 0.35);
}

/**
 * Lighten (amt > 0) or darken (amt < 0) a #rrggbb colour.
 * @param {string} hex
 * @param {number} amt -1..1
 * @returns {string}
 */
export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt);
  const r = f((n >> 16) & 255), g = f((n >> 8) & 255), b = f(n & 255);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}
