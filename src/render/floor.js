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
    this.shadowCasters = world.props.filter((p) => p.def.shadow);
    this.bakedThisFrame = 0;
    this.totalBakes = 0;
    this.frame = 0;
    /** Device pixels held by baked chunks. */
    this.pixels = 0;
    this.evictions = 0;
  }

  /**
   * Draw every chunk overlapping the view rectangle (world px). Context in world px.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} scale device px per world px
   * @param {Float64Array|number[]} view [u0,v0,u1,v1]
   * @returns {number} chunks drawn
   */
  draw(ctx, scale, view) {
    const S = this.size, cfg = this.cfg;
    const bi = bucketIndex(scale, cfg.floorMaxScale);
    this.bakedThisFrame = 0;
    let bakedPixels = 0;
    const frame = ++this.frame;
    let drawn = 0;
    // Chunk (cx,cy) spans u in [(cx - cy - 1) * S * HW, (cx - cy + 1) * S * HW], v in [(cx + cy) * S * HH, (cx + cy + 2) * S * HH].
    for (let cy = 0; cy < this.rows; cy++) {
      for (let cx = 0; cx < this.cols; cx++) {
        const u0 = (cx - cy - 1) * S * HW, u1 = u0 + 2 * S * HW;
        const v0 = (cx + cy) * S * HH, v1 = v0 + 2 * S * HH;
        if (u1 < view[0] || u0 > view[2] || v1 < view[1] || v0 > view[3]) continue;
        const i = cy * this.cols + cx;
        let c = this.chunks[i];
        // A missing chunk is always painted; a blurry one (old zoom) waits its turn.
        if (!c || (c.bi !== bi && this.bakedThisFrame < cfg.floorBakesPerFrame && bakedPixels < cfg.floorBakePixelsPerFrame)) {
          c = this.bake(cx, cy, bi);
          this.bakedThisFrame++;
          bakedPixels += c.pixels;
        }
        c.used = frame;
        const s = c.scale;
        ctx.drawImage(c.canvas, u0 - 2 / s, v0 - 2 / s, c.canvas.width / s, c.canvas.height / s);
        drawn++;
      }
    }
    if (this.pixels > cfg.floorBudgetMegapixels * 1e6) this.evict(cfg.floorBudgetMegapixels * 1e6);
    return drawn;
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
  }

  /**
   * Paint one chunk.
   * @param {number} cx
   * @param {number} cy
   * @param {number} bi zoom bucket
   * @returns {{canvas: any, bi: number, scale: number, pixels: number, used: number}}
   */
  bake(cx, cy, bi) {
    const S = this.size, s = bucketScale(bi);
    const W = Math.ceil(2 * S * HW * s) + 4, H = Math.ceil(2 * S * HH * s) + 4;
    const old = this.chunks[cy * this.cols + cx];
    const canvas = old && old.canvas.width === W && old.canvas.height === H ? old.canvas : makeCanvas(W, H);
    if (old) this.pixels -= old.pixels;
    this.pixels += W * H;
    const g = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    const u0 = (cx - cy - 1) * S * HW, v0 = (cx + cy) * S * HH;
    g.setTransform(s, 0, 0, s, 2 - u0 * s, 2 - v0 * s);
    const x0 = cx * S, y0 = cy * S, x1 = Math.min(this.w.width, x0 + S), y1 = Math.min(this.w.height, y0 + S);
    g.save();
    g.beginPath();
    g.moveTo((x0 - y0) * HW, (x0 + y0) * HH);
    g.lineTo((x1 - y0) * HW, (x1 + y0) * HH);
    g.lineTo((x1 - y1) * HW, (x1 + y1) * HH);
    g.lineTo((x0 - y1) * HW, (x0 + y1) * HH);
    g.closePath();
    g.clip();
    this.paintGround(g, x0 - 1, y0 - 1, x1 + 1, y1 + 1);
    this.paintRoad(g, x0, y0, x1, y1);
    this.paintShadows(g, x0, y0, x1, y1);
    g.restore();
    this.totalBakes++;
    const rec = { canvas, bi, scale: s, pixels: W * H, used: this.frame };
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
    for (const layer of this.layers) {
      for (let y = ya; y < yb; y++) {
        for (let x = xa; x < xb; x++) {
          const t = types[L.terrain[y * w.width + x]];
          if ((t.layer || 0) !== layer) continue;
          g.fillStyle = tileTone(t, x, y, seed);
          g.beginPath();
          // Indoor floors stay crisp even if their terrain normally blends.
          tileShape(g, x, y, L.room[y * w.width + x] >= 0 ? 0 : t.blend || 0, seed);
          g.fill();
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
      if (line.y < y0 - 1 || line.y > y1 + 1) continue;
      const period = r.dash + r.gap;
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
