/**
 * Drawing the map screen (Milestone 5): the ground and buildings seen from above and turned to match the
 * game view, so up on the map is the way W walks you (north-west) and the compass agrees with the log.
 * Unexplored ground is dark; names show for buildings you have been close to; zombies are never drawn.
 * This file only reads the simulation.
 */

import { buildingKind, buildingLabel } from '../world/names.js';

const SQRT1_2 = Math.SQRT1_2;

/**
 * Where each compass direction points on the turned map, as a screen direction (x right, y down). World north is
 * (0, -1); the map puts world (x, y) at ((x - y), (x + y)), so north is up and to the right.
 */
export const COMPASS_ON_MAP = { north: [1, -1], east: [1, 1], south: [-1, 1], west: [-1, -1] };

/**
 * Project a world direction onto the map's screen axes.
 * @param {number} dx world x (east)
 * @param {number} dy world y (south)
 * @returns {number[]} [right, down]
 */
export function mapDirection(dx, dy) { return [dx - dy, dx + dy]; }

export class MapView {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {any} sim
   * @param {any} files data files (mapscreen)
   */
  constructor(canvas, sim, files) {
    this.canvas = canvas;
    this.sim = sim;
    this.ms = files.mapscreen;
    this.w = sim.world;
    this.cx = sim.player.x; this.cy = sim.player.y;
    this.s = this.ms.zoom.default;
    this.base = this.makeBase();
    this.mask = document.createElement('canvas');
    this.mask.width = sim.exploredCols; this.mask.height = sim.exploredRows;
    this.fog = document.createElement('canvas');
    this.labels = [];
  }

  /** The ground, one 2 x 2 pixel block per tile, painted once. */
  makeBase() {
    const w = this.w, L = w.levels[0], c = document.createElement('canvas');
    c.width = w.width * 2; c.height = w.height * 2;
    const g = c.getContext('2d'), img = g.createImageData(c.width, c.height);
    const rgb = w.terrainTypes.map((t) => hex(this.ms.colours[t.id] || this.ms.colours.ground));
    for (let y = 0; y < w.height; y++) for (let x = 0; x < w.width; x++) {
      const col = rgb[L.terrain[y * w.width + x]];
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
        const k = ((y * 2 + j) * c.width + x * 2 + i) * 4;
        img.data[k] = col[0]; img.data[k + 1] = col[1]; img.data[k + 2] = col[2]; img.data[k + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  /** Transform numbers for the current view: world (x, y) to canvas (k(x - y) + ox, k(x + y) + oy). */
  frame() {
    const k = this.s * SQRT1_2, W = this.canvas.width, H = this.canvas.height;
    return { k, ox: W / 2 - k * (this.cx - this.cy), oy: H / 2 - k * (this.cx + this.cy) };
  }

  /** World metres to canvas pixels. */
  toScreen(x, y) { const f = this.frame(); return [f.k * (x - y) + f.ox, f.k * (x + y) + f.oy]; }

  /** Canvas pixels to world metres. */
  toWorld(sx, sy) { const f = this.frame(), a = (sx - f.ox) / f.k, b = (sy - f.oy) / f.k; return [(a + b) / 2, (b - a) / 2]; }

  /** Drag the map by canvas pixels. */
  pan(dx, dy) { const f = this.frame(), a = -dx / f.k, b = -dy / f.k; this.cx += (a + b) / 2; this.cy += (b - a) / 2; this.clampCentre(); }

  /** Zoom about a canvas point, keeping the ground under it still. */
  zoomAt(sx, sy, factor) {
    const z = this.ms.zoom, [wx, wy] = this.toWorld(sx, sy);
    this.s = Math.max(z.min, Math.min(z.max, this.s * factor));
    const [nx, ny] = this.toWorld(sx, sy);
    this.cx += wx - nx; this.cy += wy - ny;
    this.clampCentre();
  }

  /** Keep the middle of the view on the map. */
  clampCentre() { this.cx = Math.max(0, Math.min(this.w.width, this.cx)); this.cy = Math.max(0, Math.min(this.w.height, this.cy)); }

  /** Back to you. */
  centreOnPlayer() { this.cx = this.sim.player.x; this.cy = this.sim.player.y; }

  /** The marker under a canvas point, if any. */
  markerAt(sx, sy) {
    let best = null, bd = 12;
    for (const m of this.sim.markers) { const [x, y] = this.toScreen(m.x, m.y), d = Math.hypot(x - sx, y - sy); if (d < bd) { bd = d; best = m; } }
    return best;
  }

  /** Paint one frame. */
  draw() {
    const cv = this.canvas, g = cv.getContext('2d'), ms = this.ms, sim = this.sim, w = this.w;
    const W = cv.width, H = cv.height, { k, ox, oy } = this.frame();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = ms.colours.fog; g.fillRect(0, 0, W, H);
    g.setTransform(k, k, -k, k, ox, oy);
    g.imageSmoothingEnabled = this.s < 4;
    g.drawImage(this.base, 0, 0, w.width, w.height);
    // Buildings, outlined and coloured by what they are.
    g.lineWidth = 1.3 / this.s; g.strokeStyle = ms.colours.outline; g.lineJoin = 'round';
    for (const b of w.buildings) {
      g.fillStyle = ms.kinds[buildingKind(ms, b)].colour;
      g.fillRect(b.x, b.y, b.w, b.h); g.strokeRect(b.x, b.y, b.w, b.h);
    }
    // Fog: everything not explored, with soft edges (the explored cells scaled up smoothly cut holes in it).
    this.paintMask();
    const f = this.fog; f.width = W; f.height = H;
    const fg = f.getContext('2d');
    fg.fillStyle = ms.colours.fog; fg.fillRect(0, 0, W, H);
    fg.globalCompositeOperation = 'destination-out';
    fg.setTransform(k, k, -k, k, ox, oy);
    fg.imageSmoothingEnabled = true;
    fg.drawImage(this.mask, 0, 0, w.width, w.height);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(f, 0, 0);
    // You, then markers, then names: when two plates would overlap, the earlier one stays.
    g.font = '600 12px system-ui, sans-serif'; g.textBaseline = 'middle';
    this.labels.length = 0;
    const [px, py] = this.toScreen(sim.player.x, sim.player.y);
    this.label(g, 'You are here', px + 11, py, true);
    for (const m of sim.markers) {
      const [x, y] = this.toScreen(m.x, m.y);
      if (x < -80 || y < -20 || x > W + 80 || y > H + 20 || !m.note) continue;
      this.label(g, m.note, x + 10, y, true);
    }
    for (const b of w.buildings) {
      if (!sim.known.includes(b.id)) continue;
      const name = buildingLabel(ms, b);
      if (!name) continue;
      const [x, y] = this.toScreen(b.x + b.w / 2, b.y + b.h / 2);
      if (x < -80 || y < -20 || x > W + 80 || y > H + 20) continue;
      this.label(g, name, x, y, false);
    }
    for (const m of sim.markers) {
      const [x, y] = this.toScreen(m.x, m.y);
      if (x >= -20 && y >= -20 && x <= W + 20 && y <= H + 20) shape(g, m.shape, x, y, 6.5, m.colour, ms.colours.outline);
    }
    shape(g, 'circle', px, py, 7, ms.colours.you, ms.colours.outline);
    this.compass(g, 56, 64);
  }

  /** Turn sim.explored into the mask's pixels (opaque where explored). */
  paintMask() {
    const m = this.mask, g = m.getContext('2d'), sim = this.sim;
    const img = g.createImageData(m.width, m.height), d = img.data, e = sim.explored;
    for (let i = 0; i < e.length; i++) if (e[i]) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255; d[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0);
  }

  /** A name on a dark plate. Plates that would sit on another are left off, so the map stays readable. */
  label(g, text, x, y, left) {
    const tw = g.measureText(text).width, bx = left ? x : x - tw / 2 - 6, by = y - 10;
    const box = [bx, by, tw + 12, 20];
    for (const o of this.labels) if (box[0] < o[0] + o[2] && o[0] < box[0] + box[2] && box[1] < o[1] + o[3] && o[1] < box[1] + box[3]) return;
    this.labels.push(box);
    g.fillStyle = this.ms.colours.label;
    g.fillRect(box[0], box[1], box[2], box[3]);
    g.fillStyle = this.ms.colours.labelText;
    g.textAlign = 'left';
    g.fillText(text, box[0] + 6, y + 0.5);
  }

  /** The compass rose: where north, east, south and west lie on this turned map. */
  compass(g, x, y) {
    g.save();
    g.fillStyle = 'rgba(18,17,14,0.8)'; g.strokeStyle = this.ms.colours.outline;
    g.beginPath(); g.arc(x, y, 36, 0, Math.PI * 2); g.fill(); g.stroke();
    g.font = '700 13px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    // World north is (0, -1): on screen it is up and to the right.
    for (const [ch, name, c] of [['N', 'north', '#e2b93b'], ['E', 'east', '#d8d2bd'], ['S', 'south', '#d8d2bd'], ['W', 'west', '#d8d2bd']]) {
      const [dx, dy] = COMPASS_ON_MAP[name], l = Math.hypot(dx, dy);
      g.strokeStyle = c; g.lineWidth = ch === 'N' ? 2 : 1;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (dx / l) * 14, y + (dy / l) * 14); g.stroke();
      g.fillStyle = c; g.fillText(ch, x + (dx / l) * 26, y + (dy / l) * 26);
    }
    g.restore();
  }
}

/** A marker shape centred on (x, y). */
export function shape(g, kind, x, y, r, fill, line) {
  g.beginPath();
  if (kind === 'square') g.rect(x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7);
  else if (kind === 'diamond') { g.moveTo(x, y - r * 1.2); g.lineTo(x + r * 1.2, y); g.lineTo(x, y + r * 1.2); g.lineTo(x - r * 1.2, y); g.closePath(); }
  else if (kind === 'triangle') { g.moveTo(x, y - r * 1.1); g.lineTo(x + r * 1.1, y + r * 0.9); g.lineTo(x - r * 1.1, y + r * 0.9); g.closePath(); }
  else g.arc(x, y, r, 0, Math.PI * 2);
  g.fillStyle = fill; g.fill();
  g.lineWidth = 1.6; g.strokeStyle = line; g.stroke();
}

function hex(c) { return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; }
