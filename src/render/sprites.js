/**
 * Sprite bank. Every drawable picture has an ID ("furniture:bed_double:S", "prop:gum_tree:2:0").
 * Pictures are drawn in code by a function registered under that ID and baked into an offscreen
 * canvas per zoom bucket the first time they are needed. A PNG registered under the same ID replaces
 * the code drawing, so art can be swapped in later without touching the renderer.
 * Very large pictures (roofs at high zoom) are drawn as vectors instead of being baked.
 */
import { BoundsContext } from './boundsctx.js';

const BUCKETS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3, 4, 5];

/**
 * Smallest bake scale that is at least `scale` (so baked pictures are never blurred upward).
 * @param {number} scale device pixels per world px
 * @param {number} max
 * @returns {number} index into the bucket list
 */
export function bucketIndex(scale, max) {
  for (let i = 0; i < BUCKETS.length; i++) if (BUCKETS[i] >= scale - 1e-6 || BUCKETS[i] >= max) return i;
  return BUCKETS.length - 1;
}

/**
 * Scale for a bucket index.
 * @param {number} i
 * @returns {number}
 */
export function bucketScale(i) {
  return BUCKETS[i];
}

/**
 * Create a canvas that works in both window and worker contexts.
 * @param {number} w
 * @param {number} h
 * @returns {HTMLCanvasElement|OffscreenCanvas}
 */
export function makeCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

let probe = null;
/**
 * Make the browser paint a baked canvas now (copying it to a 1 x 1 canvas needs the whole picture), so the cost
 * lands in a frame that has time to spare instead of the first frame that shows it.
 * @param {any} c
 * @returns {void}
 */
function flush(c) {
  if (!probe) probe = makeCanvas(1, 1).getContext('2d');
  probe.drawImage(c, 0, 0, 1, 1);
}

export class SpriteBank {
  /**
   * @param {{spriteMaxScale:number, spriteMaxPixels:number}} cfg
   */
  constructor(cfg) {
    this.maxScale = cfg.spriteMaxScale;
    this.maxPixels = cfg.spriteMaxPixels;
    /** A picture bigger than this is baked in vertical strips of about this size, one strip at a time. */
    this.stripPixels = cfg.spriteStripPixels || 600000;
    /** Where the camera is looking, world px [u0, v0, u1, v1] (set by the renderer each frame; strips outside it are not baked). */
    this.view = null;
    /** @type {Map<string, any>} */
    this.recs = new Map();
    this.frame = 0;
    this.bakes = 0;
    this.pixels = 0;
    this.budgetPixels = 96e6;
  }

  /**
   * Register the code drawing for an ID. draw(ctx) paints in world px around the anchor (0,0).
   * Registering again with a different function is ignored, so callers can register lazily.
   * @param {string} id
   * @param {(ctx: CanvasRenderingContext2D) => void} draw
   * @returns {any} the record, to keep and pass to drawRec for speed
   */
  register(id, draw) {
    let r = this.recs.get(id);
    if (!r) {
      r = { id, draw, bounds: null, baked: new Array(BUCKETS.length).fill(null), strips: new Array(BUCKETS.length).fill(null), image: null, used: 0 };
      this.recs.set(id, r);
    }
    return r;
  }

  /**
   * Replace an ID's code drawing with an image. ax/ay is the anchor inside the image (px) and
   * pxPerWorldPx is how many image pixels make one world px.
   * @param {string} id
   * @param {CanvasImageSource} img
   * @param {number} ax
   * @param {number} ay
   * @param {number} pxPerWorldPx
   * @returns {void}
   */
  setImage(id, img, ax, ay, pxPerWorldPx) {
    const r = this.register(id, () => {});
    r.image = { img, ax, ay, k: pxPerWorldPx };
    r.bounds = null;
    r.baked.fill(null); r.strips.fill(null);
  }

  /**
   * Screen-space extent of a sprite in world px around its anchor: [u0, v0, u1, v1].
   * @param {any} rec
   * @returns {number[]}
   */
  bounds(rec) {
    if (!rec.bounds) {
      if (rec.image) {
        const { img, ax, ay, k } = rec.image;
        rec.bounds = [-ax / k, -ay / k, (/** @type {any} */ (img).width - ax) / k, (/** @type {any} */ (img).height - ay) / k];
      } else {
        const b = new BoundsContext();
        rec.draw(/** @type {any} */ (b));
        rec.bounds = b.bounds();
      }
    }
    return rec.bounds;
  }

  /**
   * Draw a sprite with its anchor at world px (u, v). The context must already be in world px.
   * @param {CanvasRenderingContext2D} ctx
   * @param {any} rec from register()
   * @param {number} u
   * @param {number} v
   * @param {number} scale device pixels per world px
   * @returns {void}
   */
  drawRec(ctx, rec, u, v, scale) {
    rec.used = this.frame;
    if (rec.image) {
      const { img, ax, ay, k } = rec.image;
      const im = /** @type {any} */ (img);
      ctx.drawImage(img, u - ax / k, v - ay / k, im.width / k, im.height / k);
      return;
    }
    const b = this.bounds(rec);
    const bi = bucketIndex(scale, this.maxScale);
    const s = BUCKETS[bi];
    const w = Math.ceil((b[2] - b[0]) * s) + 2, h = Math.ceil((b[3] - b[1]) * s) + 2;
    if (w * h > this.maxPixels || w <= 2 || h <= 2) {
      ctx.save();
      ctx.translate(u, v);
      rec.draw(ctx);
      ctx.restore();
      return;
    }
    if (w * h > this.stripPixels) { this.drawStrips(ctx, rec, bi, b, w, h, u, v, scale); return; }
    const c = rec.baked[bi] || this.bake(rec, bi, b, w, h);
    // Land the picture on a whole device pixel: a copy with no fractional shift is much cheaper than a filtered one.
    ctx.drawImage(c, Math.round((u + b[0] - 1 / s) * scale) / scale, Math.round((v + b[1] - 1 / s) * scale) / scale, w / s, h / s);
  }

  /**
   * Draw a big picture (a long roof) from vertical strips, baking only the strips in view. Strips overlap
   * by two pixels so no seam shows between them.
   */
  drawStrips(ctx, rec, bi, b, w, h, u, v, scale) {
    const s = BUCKETS[bi], n = Math.ceil((w * h) / this.stripPixels), sw = Math.ceil(w / n);
    const st = rec.strips[bi] || (rec.strips[bi] = new Array(n).fill(null));
    const y = Math.round((v + b[1] - 1 / s) * scale) / scale, vw = this.view;
    for (let k = 0; k < n; k++) {
      const x0 = k * sw, wk = Math.min(sw + 2, w - x0), wx = u + b[0] - 1 / s + x0 / s;
      if (vw && (wx > vw[2] || wx + wk / s < vw[0])) continue;
      const c = st[k] || this.bakeStrip(rec, bi, b, w, h, k, sw, st);
      ctx.drawImage(c, Math.round(wx * scale) / scale, y, wk / s, h / s);
    }
  }

  /** Paint one strip of a big picture. */
  bakeStrip(rec, bi, b, w, h, k, sw, st) {
    const s = BUCKETS[bi], x0 = k * sw, wk = Math.min(sw + 2, w - x0);
    const c = makeCanvas(wk, h);
    const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
    g.setTransform(s, 0, 0, s, 1 - b[0] * s - x0, 1 - b[1] * s);
    rec.draw(g);
    st[k] = c;
    this.bakes++;
    this.pixels += wk * h;
    if (this.pixels > this.budgetPixels) this.evict();
    return c;
  }

  /** Paint a sprite into its own canvas at a scale bucket. */
  bake(rec, bi, b, w, h) {
    const s = BUCKETS[bi];
    const c = makeCanvas(w, h);
    const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
    g.setTransform(s, 0, 0, s, (1 - b[0] * s), (1 - b[1] * s));
    rec.draw(g);
    rec.baked[bi] = c;
    this.bakes++;
    this.pixels += w * h;
    if (this.pixels > this.budgetPixels) this.evict();
    return c;
  }

  /**
   * Bake a sprite's picture ahead of its first draw (so walking into a new street does not paint a hundred
   * of them in one frame). Returns true if it painted something.
   * @param {any} rec from register()
   * @param {number} scale device pixels per world px
   * @returns {boolean}
   */
  warm(rec, scale) {
    if (rec.image) return false;
    const bi = bucketIndex(scale, this.maxScale);
    const b = this.bounds(rec), s = BUCKETS[bi];
    const w = Math.ceil((b[2] - b[0]) * s) + 2, h = Math.ceil((b[3] - b[1]) * s) + 2;
    if (w * h > this.maxPixels || w <= 2 || h <= 2) return false;
    rec.used = this.frame;
    if (w * h > this.stripPixels) {
      const n = Math.ceil((w * h) / this.stripPixels), sw = Math.ceil(w / n), vw = this.view, m = 700;
      const st = rec.strips[bi] || (rec.strips[bi] = new Array(n).fill(null));
      for (let k = 0; k < n; k++) {
        const wx = b[0] + (k * sw) / s;
        if (st[k] || (vw && (wx > vw[2] + m || wx + sw / s < vw[0] - m))) continue;
        flush(this.bakeStrip(rec, bi, b, w, h, k, sw, st));
        return true;
      }
      return false;
    }
    if (rec.baked[bi]) return false;
    flush(this.bake(rec, bi, b, w, h));
    return true;
  }

  /** Free baked canvases that have not been used for a while. */
  evict() {
    const old = this.frame - 120;
    for (const r of this.recs.values()) {
      if (r.used > old) continue;
      for (let i = 0; i < r.baked.length; i++) {
        const c = r.baked[i];
        if (c) { this.pixels -= c.width * c.height; r.baked[i] = null; }
        const st = r.strips[i];
        if (st) { for (const q of st) if (q) this.pixels -= q.width * q.height; r.strips[i] = null; }
      }
    }
  }

  /** Forget every baked canvas (for example after the device pixel ratio changes). */
  clear() {
    for (const r of this.recs.values()) { r.baked.fill(null); r.strips.fill(null); }
    this.pixels = 0;
  }

  /** Count of IDs and baked pixels, for the debug panel. */
  stats() {
    return { ids: this.recs.size, bakes: this.bakes, megapixels: Math.round(this.pixels / 1e5) / 10 };
  }
}
