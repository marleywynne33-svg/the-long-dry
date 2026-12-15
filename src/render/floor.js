/**
 * Floor chunk cache. The ground of each 8x8-tile chunk (terrain, detail, road markings and the soft
 * shadows of static props) is painted once into an offscreen canvas at the current zoom bucket and
 * reused every frame. A few chunks are re-baked per frame after a zoom change; until then the old
 * bake is drawn scaled, so zooming never stalls.
 */
import { tileShape, tileDetail, tileTone } from './terrain.js';
import { makeCanvas, bucketIndex, bucketScale } from './sprites.js';
import { rgba } from './color.js';

const HW = 32, HH = 16;

export class FloorCache {
  /**
   * @param {any} world
   * @param {any} renderCfg data/render.json
   * @param {any} terrainCfg data/terrain.json
   */
  constructor(world, renderCfg, terrainCfg) {
    this.w = world;
    this.cfg = renderCfg;
    this.road = terrainCfg.roadLine;
    this.size = renderCfg.chunkTiles;
    this.cols = Math.ceil(world.width / this.size);
    this.rows = Math.ceil(world.height / this.size);
    this.chunks = new Array(this.cols * this.rows).fill(null);
    this.layers = [...new Set(world.terrainTypes.map((t) => t.layer || 0))].sort((a, b) => a - b);
    this.shadowCasters = world.props.filter((p) => p.def.shadow && !p.hidden);
    this.bakedThisFrame = 0;
    this.totalBakes = 0;
    this.frame = 0;
    /** Device pixels held by baked chunks. */
    this.pixels = 0;
    this.evictions = 0;
    /** False until the first view has been painted in full (a new game, a load, a teleport). */
    this.warm = false;
  }

  /**
   * Draw every chunk overlapping the view rectangle (world px). The context is in world px on entry
   * and is left in world px. Once the zoom has settled, chunks are re-painted at exactly the
   * screen's scale and copied onto whole device pixels, which is far cheaper than stretching them
   * (and sharper). While zooming, the existing pictures are stretched.
   * @param {CanvasRenderingContext2D} ctx
   * @param {{scale:number, tx:number, ty:number}} cam device px per world px and the offset
   * @param {Float64Array|number[]} view [u0,v0,u1,v1]
   * @param {boolean} settled true when the zoom is not changing
   * @param {boolean} [canPrefetch] false when the last frame ran late (no look-ahead bake on top of it)
   * @returns {number} chunks drawn
   */
  draw(ctx, cam, view, settled, canPrefetch = true) {
    const S = this.size, cfg = this.cfg, scale = cam.scale;
    // The scale to paint at: exact when settled (capped for memory), else the nearest preset.
    const want = settled ? Math.min(scale, cfg.floorMaxScale) : bucketScale(bucketIndex(scale, cfg.floorMaxScale));
    this.bakedThisFrame = 0;
    let bakedPixels = 0, missingBaked = 0;
    const frame = ++this.frame;
    let drawn = 0;
    // The very first view is painted in full; after that, new ground is baked a chunk a frame
    // (and ahead of the view, below), so walking across a big map never stalls a frame.
    const cold = !this.warm;
    // Chunk (cx,cy) spans u in [(cx - cy - 1) * S * HW, (cx - cy + 1) * S * HW], v in [(cx + cy) * S * HH, (cx + cy + 2) * S * HH].
    for (let cy = 0; cy < this.rows; cy++) {
      for (let cx = 0; cx < this.cols; cx++) {
        const u0 = (cx - cy - 1) * S * HW, u1 = u0 + 2 * S * HW;
        const v0 = (cx + cy) * S * HH, v1 = v0 + 2 * S * HH;
        if (u1 < view[0] || u0 > view[2] || v1 < view[1] || v0 > view[3]) continue;
        const i = cy * this.cols + cx;
        let c = this.chunks[i];
        if (!c) {
          // A missing chunk waits its turn once the view is warm (it is drawn on a later frame).
          if (!cold && missingBaked >= cfg.floorMissingBakesPerFrame) continue;
          c = this.bake(cx, cy, want);
          missingBaked++;
          this.bakedThisFrame++;
          bakedPixels += c.pixels;
        } else if (settled && c.scale !== want && this.bakedThisFrame < cfg.floorBakesPerFrame && bakedPixels < cfg.floorBakePixelsPerFrame) {
          // One at another scale waits its turn too (settled only).
          c = this.bake(cx, cy, want);
          this.bakedThisFrame++;
          bakedPixels += c.pixels;
        }
        c.used = frame;
        if (c.scale === scale) {
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.drawImage(c.canvas, c.ox + cam.tx, c.oy + cam.ty);
          ctx.setTransform(scale, 0, 0, scale, cam.tx, cam.ty);
        } else {
          const s = c.scale;
          ctx.drawImage(c.canvas, c.ox / s, c.oy / s, c.canvas.width / s, c.canvas.height / s);
        }
        drawn++;
      }
    }
    this.warm = true;
    if (settled && canPrefetch && this.bakedThisFrame === 0) this.prefetch(view, want);
    if (this.pixels > cfg.floorBudgetMegapixels * 1e6) this.evict(cfg.floorBudgetMegapixels * 1e6);
    return drawn;
  }

  /**
   * On a frame that baked nothing, bake the missing chunk nearest the view that lies just outside
   * it (a margin of floorPrefetchPx), so it is there before you walk into it.
   * @param {Float64Array|number[]} view [u0,v0,u1,v1]
   * @param {number} scale device px per world px to paint at
   * @returns {void}
   */
  prefetch(view, scale) {
    const S = this.size, [mu, mv] = this.cfg.floorPrefetchPx;
    const cu = (view[0] + view[2]) / 2, cv = (view[1] + view[3]) / 2;
    let best = -1, bd = Infinity, bx = 0, by = 0;
    for (let cy = 0; cy < this.rows; cy++) {
      for (let cx = 0; cx < this.cols; cx++) {
        const u0 = (cx - cy - 1) * S * HW, u1 = u0 + 2 * S * HW;
        const v0 = (cx + cy) * S * HH, v1 = v0 + 2 * S * HH;
        if (u1 < view[0] - mu || u0 > view[2] + mu || v1 < view[1] - mv || v0 > view[3] + mv) continue;
        const i = cy * this.cols + cx;
        if (this.chunks[i]) continue;
        const d = Math.hypot((u0 + u1) / 2 - cu, (v0 + v1) / 2 - cv);
        if (d < bd) { bd = d; best = i; bx = cx; by = cy; }
      }
    }
    if (best < 0) return;
    const c = this.bake(bx, by, scale);
    c.used = this.frame - 1;
    this.bakedThisFrame++;
  }

  /**
   * Free the chunks unseen for longest until the cache fits the budget. Chunks on screen stay.
   * @param {number} budget device pixels
   * @returns {void}
   */
  evict(budget) {
    while (this.pixels > budget) {
      let oldest = -1, when = this.frame;
      for (let i = 0; i < this.chunks.length; i++) {
        const c = this.chunks[i];
        if (c && c.used < when) { when = c.used; oldest = i; }
      }
      if (oldest < 0) return;
      this.pixels -= this.chunks[oldest].pixels;
      this.chunks[oldest] = null;
      this.evictions++;
    }
  }

  /**
   * Cache size for the debug panel.
   * @returns {{chunks: number, megapixels: number, evictions: number}}
   */
  stats() {
    let n = 0;
    for (const c of this.chunks) if (c) n++;
    return { chunks: n, megapixels: this.pixels / 1e6, evictions: this.evictions };
  }

  /** Forget all bakes (map changed, or device pixel ratio changed). */
  invalidate() {
    this.chunks.fill(null);
    this.pixels = 0;
    this.warm = false;
  }

  /**
   * Paint one chunk.
   * @param {number} cx
   * @param {number} cy
   * @param {number} s device px per world px to paint at
   * @returns {{canvas: any, scale: number, ox: number, oy: number, pixels: number, used: number}}
   */
  bake(cx, cy, s) {
    const S = this.size;
    const W = Math.ceil(2 * S * HW * s) + 6, H = Math.ceil(2 * S * HH * s) + 6;
    const old = this.chunks[cy * this.cols + cx];
    const canvas = old && old.canvas.width === W && old.canvas.height === H ? old.canvas : makeCanvas(W, H);
    if (old) this.pixels -= old.pixels;
    this.pixels += W * H;
    const g = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    const u0 = (cx - cy - 1) * S * HW, v0 = (cx + cy) * S * HH;
    // Pixel (i, j) of the picture is world px ((i + ox) / s, (j + oy) / s). Whole-number offsets
    // keep the picture on the same pixel grid as the screen, so it can be copied without stretching.
    const ox = Math.floor(u0 * s) - 2, oy = Math.floor(v0 * s) - 2;
    g.setTransform(s, 0, 0, s, -ox, -oy);
    const x0 = cx * S, y0 = cy * S, x1 = Math.min(this.w.width, x0 + S), y1 = Math.min(this.w.height, y0 + S);
    g.save();
    // Clip to the chunk's diamond grown by about 1.5 device px, so neighbouring chunks overlap
    // slightly instead of leaving a soft see-through line where their edges meet. The overlap
    // holds the same tiles in both chunks (each paints one tile beyond its border).
    const cu = ((x0 - y0) + (x1 - y1)) / 2 * HW, cv = ((x0 + y0) + (x1 + y1)) / 2 * HH;
    const grow = 1 + 1.5 / (Math.max(1, (x1 - x0 + y1 - y0) / 2) * HH * s);
    g.beginPath();
    g.moveTo(cu + ((x0 - y0) * HW - cu) * grow, cv + ((x0 + y0) * HH - cv) * grow);
    g.lineTo(cu + ((x1 - y0) * HW - cu) * grow, cv + ((x1 + y0) * HH - cv) * grow);
    g.lineTo(cu + ((x1 - y1) * HW - cu) * grow, cv + ((x1 + y1) * HH - cv) * grow);
    g.lineTo(cu + ((x0 - y1) * HW - cu) * grow, cv + ((x0 + y1) * HH - cv) * grow);
    g.closePath();
    g.clip();
    this.seamWidth = 1.25 / s;
    this.paintGround(g, x0 - 1, y0 - 1, x1 + 1, y1 + 1);
    this.paintRoad(g, x0, y0, x1, y1);
    this.paintShadows(g, x0, y0, x1, y1);
    g.restore();
    this.totalBakes++;
    const rec = { canvas, scale: s, ox, oy, pixels: W * H, used: this.frame };
    this.chunks[cy * this.cols + cx] = rec;
    return rec;
  }

  /**
   * Paint terrain tiles in layer order, then their detail, for tiles x0..x1, y0..y1 (end exclusive).
   * @param {CanvasRenderingContext2D} g chunk context, in world px
   * @param {number} x0
   * @param {number} y0
   * @param {number} x1
   * @param {number} y1
   * @returns {void}
   */
  paintGround(g, x0, y0, x1, y1) {
    const w = this.w, L = w.levels[0], types = w.terrainTypes, seed = w.seed;
    const xa = Math.max(0, x0), ya = Math.max(0, y0), xb = Math.min(w.width, x1), yb = Math.min(w.height, y1);
    g.lineWidth = this.seamWidth || 0.02;
    g.lineJoin = 'round';
    for (const layer of this.layers) {
      for (let y = ya; y < yb; y++) {
        for (let x = xa; x < xb; x++) {
          const t = types[L.terrain[y * w.width + x]];
          if ((t.layer || 0) !== layer) continue;
          const tone = tileTone(t, x, y, seed);
          g.fillStyle = tone;
          g.beginPath();
          // Indoor floors stay crisp even if their terrain normally blends.
          tileShape(g, x, y, L.room[y * w.width + x] >= 0 ? 0 : t.blend || 0, seed);
          g.fill();
          // A thin outline in the same colour closes the soft gap that smoothing leaves between
          // two tiles, which otherwise shows as a faint dark grid.
          g.strokeStyle = tone;
          g.stroke();
        }
      }
    }
    for (let y = ya; y < yb; y++) {
      for (let x = xa; x < xb; x++) {
        const t = types[L.terrain[y * w.width + x]];
        if (t.detail && t.detail !== 'none') tileDetail(g, t, x, y, tileTone(t, x, y, seed), seed);
      }
    }
  }

  /**
   * Paint the dashed centre line of every road crossing the tile range.
   * @param {CanvasRenderingContext2D} g
   * @param {number} x0
   * @param {number} y0
   * @param {number} x1
   * @param {number} y1
   * @returns {void}
   */
  paintRoad(g, x0, y0, x1, y1) {
    const r = this.road;
    if (!r) return;
    g.fillStyle = r.color;
    for (const line of this.w.roadLines) {
      const period = r.dash + r.gap;
      if (line.x !== undefined) {
        // North to south: dashes run along y at a fixed x.
        if (line.x < x0 - 1 || line.x > x1 + 1) continue;
        const hx = r.width / 2;
        g.fillStyle = r.color;
        for (let y = line.y0 + r.gap / 2; y < line.y1; y += period) {
          if (y + r.dash < y0 - 1 || y > y1 + 1) continue;
          const a = y, b = Math.min(line.y1, y + r.dash);
          g.beginPath();
          g.moveTo(((line.x - hx) - a) * HW, ((line.x - hx) + a) * HH);
          g.lineTo(((line.x - hx) - b) * HW, ((line.x - hx) + b) * HH);
          g.lineTo(((line.x + hx) - b) * HW, ((line.x + hx) + b) * HH);
          g.lineTo(((line.x + hx) - a) * HW, ((line.x + hx) + a) * HH);
          g.closePath();
          g.fill();
        }
        continue;
      }
      if (line.y < y0 - 1 || line.y > y1 + 1) continue;
      for (let x = line.x0 + r.gap / 2; x < line.x1; x += period) {
        if (x + r.dash < x0 - 1 || x > x1 + 1) continue;
        const a = x, b = Math.min(line.x1, x + r.dash), hy = r.width / 2;
        g.beginPath();
        g.moveTo((a - (line.y - hy)) * HW, (a + line.y - hy) * HH);
        g.lineTo((b - (line.y - hy)) * HW, (b + line.y - hy) * HH);
        g.lineTo((b - (line.y + hy)) * HW, (b + line.y + hy) * HH);
        g.lineTo((a - (line.y + hy)) * HW, (a + line.y + hy) * HH);
        g.closePath();
        g.fill();
      }
    }
  }

  /**
   * Paint the soft ground shadows of static props near the tile range.
   * @param {CanvasRenderingContext2D} g
   * @param {number} x0
   * @param {number} y0
   * @param {number} x1
   * @param {number} y1
   * @returns {void}
   */
  paintShadows(g, x0, y0, x1, y1) {
    const col = this.cfg.shadow.color;
    for (const p of this.shadowCasters) {
      const sh = p.def.shadow;
      const cx = p.x + (sh.dx || 0), cy = p.y + (sh.dy || 0);
      const r = Math.max(sh.rx, sh.ry);
      if (cx + r < x0 || cx - r > x1 || cy + r < y0 || cy - r > y1) continue;
      softShadow(g, cx, cy, sh.rx, sh.ry, col, sh.alpha);
    }
  }
}

/**
 * A soft elliptical ground shadow: solid core fading out at the rim.
 * @param {CanvasRenderingContext2D} g
 * @param {number} cx world x
 * @param {number} cy world y
 * @param {number} rx metres
 * @param {number} ry metres
 * @param {string} color
 * @param {number} alpha
 * @returns {void}
 */
export function softShadow(g, cx, cy, rx, ry, color, alpha) {
  const u = (cx - cy) * HW, v = (cx + cy) * HH;
  const R = Math.max(rx, ry) * HW * Math.SQRT2;
  g.save();
  g.translate(u, v);
  g.scale(1, 0.5 * (ry / rx || 1));
  const grad = g.createRadialGradient(0, 0, 0, 0, 0, R);
  grad.addColorStop(0, rgba(color, alpha));
  grad.addColorStop(0.6, rgba(color, alpha * 0.85));
  grad.addColorStop(1, rgba(color, 0));
  g.fillStyle = grad;
  g.beginPath();
  g.arc(0, 0, R, 0, Math.PI * 2);
  g.fill();
  g.restore();
}
