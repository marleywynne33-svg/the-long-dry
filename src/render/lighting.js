/**
 * Day and night. At night a dark navy layer covers the scene; light cuts holes in it:
 * a small glow round the player, rooms with the power on, and the spill from their windows.
 * The layer is drawn at reduced resolution and scaled up, which softens its edges for free.
 * A warm tint is added inside light, and an orange tint at sunrise and sunset.
 */
import { makeCanvas } from './sprites.js';
import { rgba } from './color.js';
import { FEATURE, edgeIndexN, edgeIndexW } from '../world/world.js';
import { blocksSight } from '../world/bars.js';

const HW = 32, HH = 16, ZP = 32, SQ2 = Math.SQRT2;

/**
 * Light sources that never move: lit rooms (as screen hexagons) and their windows.
 * @param {any} world
 * @returns {{rooms: {room:number, rects:number[][]}[], windows: {x:number, y:number, rooms:number[]}[]}}
 */
export function collectLights(world) {
  const rooms = world.rooms.filter((r) => r.lit).map((r) => ({ room: r.index, rects: r.rects, level: r.level || 0 }));
  const windows = [];
  // Every floor's windows (Milestone 6B): an upstairs window's glow sits a storey up.
  for (const key of Object.keys(world.levels)) {
    const z = Number(key), L = world.levels[key];
    const roomAt = (x, y) => (x < 0 || y < 0 || x >= world.width || y >= world.height ? -1 : L.room[y * world.width + x]);
    const find = (side, x, y) => world.windows.find((q) => q.side === side && q.x === x && q.y === y && (q.z || 0) === z);
    for (let y = 0; y <= world.height; y++) {
      for (let x = 0; x < world.width; x++) {
        if (L.featN[edgeIndexN(world, x, y)] !== FEATURE.window) continue;
        const a = roomAt(x, y - 1), b = roomAt(x, y);
        windows.push({ x: x + 0.5, y, z, rooms: [a, b], dx: 0, dy: a >= 0 && world.rooms[a].lit ? 1 : -1, ref: find('N', x, y) });
      }
    }
    for (let y = 0; y < world.height; y++) {
      for (let x = 0; x <= world.width; x++) {
        if (L.featW[edgeIndexW(world, x, y)] !== FEATURE.window) continue;
        const a = roomAt(x - 1, y), b = roomAt(x, y);
        windows.push({ x, y: y + 0.5, z, rooms: [a, b], dx: a >= 0 && world.rooms[a].lit ? 1 : -1, dy: 0, ref: find('W', x, y) });
      }
    }
  }
  return { rooms, windows };
}

function boxHull(g, x0, y0, x1, y1, h, z0 = 0) {
  // Outline of a box [x0,x1]x[y0,y1]x[z0,z0+h] as seen by the camera: a hexagon.
  const P = (x, y, z, f) => { const u = (x - y) * HW, v = (x + y) * HH - (z + z0) * ZP; if (f) g.moveTo(u, v); else g.lineTo(u, v); };
  P(x0, y0, h, true); P(x1, y0, h); P(x1, y0, 0); P(x1, y1, 0); P(x0, y1, 0); P(x0, y1, h);
  g.closePath();
}

export class Lighting {
  /**
   * @param {any} world
   * @param {any} cfg data/render.json lighting
   */
  constructor(world, cfg) {
    this.cfg = cfg;
    this.world = world;
    this.lights = collectLights(world);
    this.canvas = null;
    this.g = null;
    const ws = cfg.windowSpill;
    this.spillBands = [[0.5, ws.clear], [1, ws.clear * 0.4]];
    /** Warm gradients, centred on the origin, by kind and alpha step: made once, reused. */
    this.grads = new Map();
  }

  /**
   * A warm radial gradient centred on (0, 0), cached by its strength (255 steps).
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} kind 0 player, 1 window
   * @param {number} radius world px
   * @param {string} color
   * @param {number} alpha
   * @returns {CanvasGradient}
   */
  warm(ctx, kind, radius, color, alpha) {
    const step = Math.round(Math.max(0, Math.min(1, alpha)) * 255);
    const key = kind * 256 + step;
    let gr = this.grads.get(key);
    if (!gr) {
      gr = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
      gr.addColorStop(0, rgba(color, step / 255));
      gr.addColorStop(1, rgba(color, 0));
      this.grads.set(key, gr);
    }
    return gr;
  }

  /**
   * Is a room's light on? (Milestone 1: lit rooms of powered buildings, whenever it is dark.)
   * @param {number} room
   * @returns {boolean}
   */
  roomLit(room) {
    if (room < 0) return false;
    const r = this.world.rooms[room];
    return !!r.lit && !!this.world.buildings[r.building].power;
  }

  /**
   * Draw the night layer and tints over the finished scene.
   * @param {CanvasRenderingContext2D} ctx main context (any transform; reset here)
   * @param {import('./camera.js').Camera} cam
   * @param {number} darkness 0 day .. 1 full night
   * @param {number} dusk 0..1 golden-hour strength
   * @param {{x:number, y:number, torch?: any}} player interpolated position, and the torch beam
   *   ({cone, beam} polygons in world px and its strength 0..1) when it is on
   * @param {number} inside building the player is inside (its roof is off, so its rooms show), or -1
   * @param {{x:number, y:number, r:number}[]|null} [fires] lit campfires: warm round lights of radius r metres
   * @param {number} [level] the floor you are on (its rooms show their light), or -1 on the stairs (both floors)
   * @returns {void}
   */
  draw(ctx, cam, darkness, dusk, player, inside, fires = null, level = 0) {
    const S = this.world.storey || 2.7, ph = player.h || 0;
    const ups = inside >= 0 && this.world.buildings[inside].upRooms && this.world.buildings[inside].upRooms.length;
    const showRoom = (r) => this.roomLit(r.room) && this.world.rooms[r.room].building === inside && (level < 0 || !ups || r.level === level);
    const c = this.cfg;
    const W = cam.viewW * cam.dpr, H = cam.viewH * cam.dpr;
    if (dusk > 0.01) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = rgba(c.dusk, c.duskAlpha * dusk);
      ctx.fillRect(0, 0, W, H);
    }
    if (darkness < 0.01) return;
    const k = c.lightmapScale;
    const lw = Math.max(1, Math.ceil(W * k)), lh = Math.max(1, Math.ceil(H * k));
    if (!this.canvas || this.canvas.width !== lw || this.canvas.height !== lh) {
      this.canvas = makeCanvas(lw, lh);
      this.g = /** @type {CanvasRenderingContext2D} */ (this.canvas.getContext('2d'));
    }
    const g = this.g;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, lw, lh);
    g.fillStyle = rgba(c.night, c.nightAlpha * darkness);
    g.fillRect(0, 0, lw, lh);
    g.globalCompositeOperation = 'destination-out';
    g.setTransform(cam.scale * k, 0, 0, cam.scale * k, cam.tx * k, cam.ty * k);
    // Room light only where the player can see in: the building they are inside has no roof drawn.
    // From outside, lit rooms show through their windows instead.
    for (const r of this.lights.rooms) {
      if (!showRoom(r)) continue;
      g.fillStyle = rgba('#000000', c.roomLight.clear);
      g.beginPath();
      for (const [x, y, w, h] of r.rects) boxHull(g, x, y, x + w, y + h, 2.7, r.level * S);
      g.fill();
    }
    for (const wdw of this.lights.windows) {
      wdw.shown = false;
      if (!this.roomLit(wdw.rooms[0]) && !this.roomLit(wdw.rooms[1])) continue;
      // A tarp, sheet metal or a second plank keeps the light in (reference 29: "Tarp: hides light").
      if (wdw.ref && blocksSight(this.world.barricadeCfg, wdw.ref)) continue;
      // Light thrown out of a window on the far side of a roofed house would show on the roof.
      const own = this.world.rooms[this.roomLit(wdw.rooms[0]) ? wdw.rooms[0] : wdw.rooms[1]].building;
      if (wdw.dx + wdw.dy < 0 && own !== inside) continue;
      wdw.shown = true;
      const R = c.windowSpill.radius;
      const gx = wdw.x + wdw.dx * R * 0.45, gy = wdw.y + wdw.dy * R * 0.45;
      wdw.gx = gx; wdw.gy = gy;
      this.glow(g, gx, gy, 0.6 + wdw.z * S, R, this.spillBands);
    }
    const pg = c.playerGlow;
    this.glow(g, player.x, player.y, 0.7 + ph, pg.radius, pg.bands);
    if (fires) for (const f of fires) this.glow(g, f.x, f.y, 0.4, f.r, pg.bands);
    const tc = player.torch, T = this.torchCfg;
    if (tc && T) {
      // The torch: the whole view cone lit a little, the beam in the middle lit well.
      const a1 = T.coneClear * tc.strength, want = 1 - T.beamClear * tc.strength;
      this.poly(g, tc.cone, rgba('#000000', a1));
      // The beam is cut again so that, together with the cone, it removes exactly beamClear.
      this.poly(g, tc.beam, rgba('#000000', Math.max(0, 1 - want / (1 - a1))));
    }
    g.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(/** @type {any} */ (this.canvas), 0, 0, lw, lh, 0, 0, W, H);
    // Warm tint inside the light. Gradients sit at the origin; the transform moves them into place.
    ctx.globalCompositeOperation = 'lighter';
    const u = (player.x - player.y) * HW, v = (player.x + player.y) * HH - (0.7 + ph) * ZP;
    const R = pg.radius * HW * SQ2;
    ctx.setTransform(cam.scale, 0, 0, cam.scale, cam.tx + u * cam.scale, cam.ty + v * cam.scale);
    ctx.fillStyle = this.warm(ctx, 0, R * 0.8, pg.warm, pg.warmAlpha * darkness);
    ctx.beginPath(); ctx.ellipse(0, 0, R, R * 0.6, 0, 0, Math.PI * 2); ctx.fill();
    if (tc && T) {
      ctx.setTransform(cam.scale, 0, 0, cam.scale, cam.tx, cam.ty);
      this.poly(ctx, tc.beam, rgba(T.warm, T.warmAlpha * darkness * tc.strength));
    }
    if (fires && fires.length) {
      const Rf = fires[0].r * HW * SQ2, fg = this.warm(ctx, 2, Rf * 0.8, '#ffb25a', pg.warmAlpha * 1.3 * darkness);
      for (const f of fires) {
        const fu = (f.x - f.y) * HW, fv = (f.x + f.y) * HH - 0.4 * ZP, k = f.r / fires[0].r;
        ctx.setTransform(cam.scale, 0, 0, cam.scale, cam.tx + fu * cam.scale, cam.ty + fv * cam.scale);
        ctx.fillStyle = fg;
        ctx.beginPath(); ctx.ellipse(0, 0, Rf * k, Rf * k * 0.6, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
    const R2 = c.windowSpill.radius * HW * SQ2;
    const wg = this.warm(ctx, 1, R2, c.roomLight.warm, c.windowSpill.warmAlpha * darkness);
    for (const wdw of this.lights.windows) {
      if (!wdw.shown) continue;
      const wu = (wdw.gx - wdw.gy) * HW, wv = (wdw.gx + wdw.gy) * HH - (0.6 + wdw.z * S) * ZP;
      ctx.setTransform(cam.scale, 0, 0, cam.scale, cam.tx + wu * cam.scale, cam.ty + wv * cam.scale);
      ctx.fillStyle = wg;
      ctx.beginPath(); ctx.ellipse(0, 0, R2, R2 * 0.62, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.setTransform(cam.scale, 0, 0, cam.scale, cam.tx, cam.ty);
    ctx.fillStyle = rgba(c.roomLight.warm, c.roomLight.warmAlpha * darkness);
    ctx.beginPath();
    for (const r of this.lights.rooms) {
      if (!showRoom(r)) continue;
      for (const [x, y, w, h] of r.rects) boxHull(ctx, x, y, x + w, y + h, 2.7, r.level * S);
    }
    ctx.fill();
    ctx.restore();
  }

  /**
   * Fill a polygon given as flat [u0, v0, u1, v1, ...] world px.
   * @param {CanvasRenderingContext2D} g
   * @param {number[]} pts
   * @param {string} fill
   * @returns {void}
   */
  poly(g, pts, fill) {
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
    g.closePath();
    g.fill();
  }

  /**
   * Cut a stepped round light into the night layer (destination-out). Bands are
   * [fraction of radius, how much darkness is removed], outermost last; each band's
   * removal is exact, not compounded.
   */
  glow(g, x, y, z, radius, bands) {
    const u = (x - y) * HW, v = (x + y) * HH - z * ZP;
    const rx = radius * HW * SQ2, ry = radius * HH * SQ2 * 1.25;
    let remaining = 1;
    for (let i = bands.length - 1; i >= 0; i--) {
      const [f, clear] = bands[i];
      const want = 1 - clear;
      const a = remaining > 0 ? 1 - want / remaining : 0;
      remaining = want;
      if (a <= 0) continue;
      g.fillStyle = rgba('#000000', Math.min(1, a));
      g.beginPath();
      g.ellipse(u, v, rx * f, ry * f, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
}
