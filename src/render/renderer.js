/**
 * Draws one frame: floor chunks, flat things, shadows, the depth-sorted pass (walls, furniture,
 * props, doors, characters, roofs) with fading, then night lighting and the debug overlay.
 * Reads simulation state only; never changes it.
 */
import { createCamera, updateCamera, viewRect, snapCamera } from './camera.js';
import { SpriteBank } from './sprites.js';
import { FloorCache, softShadow } from './floor.js';
import { buildScene } from './scene.js';
import { DepthSorter } from './depthsort.js';
import { updateFades, playerPlace } from './fade.js';
import { Lighting } from './lighting.js';
import { drawCharacter } from './character.js';
import { makeDrawable, setBox } from './drawable.js';
import { hourOfDay, daylight, goldenHour } from '../core/time.js';

const HW = 32, HH = 16, ZP = 32;

function lerpAngle(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

export class Renderer {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {any} files data files
   */
  constructor(canvas, files) {
    this.canvas = canvas;
    this.ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d', { alpha: false }));
    this.files = files;
    this.cfg = files.render;
    this.sprites = new SpriteBank(this.cfg);
    this.sorter = new DepthSorter(1024);
    this.camera = createCamera(this.cfg, 0, 0);
    this.view = new Float64Array(4);
    this.visible = [];
    this.time = 0;
    this.dpr = 1;
    this.stats = { drawables: 0, sorted: 0, pairs: 0, chunks: 0, ms: 0 };
    this.overlay = null;
    /** @type {{id:string, img:any, ax:number, ay:number, k:number}[]} PNG art loaded by main.js */
    this.overrides = [];
    this.look = files.player.appearance;
    this.pv = { x: 0, y: 0, facing: 0, mode: 'walk', moving: false, phase: 0, idleTime: 0, backwards: false };
    this.pbox = [0, 0, 0, 0, 0, 0];
    this.prect = [0, 0, 0, 0];
    this.rc = {
      outline: this.cfg.outline, lw: 1.1, scale: 1, night: 0, alphaT: 0, time: 0,
      sprites: this.sprites, roomLit: (r) => (this.lighting ? this.lighting.roomLit(r) : false), focusDoor: null,
    };
  }

  /**
   * Prepare for a simulation's world (call again after loading another map or save).
   * @param {any} sim
   * @returns {void}
   */
  setSim(sim) {
    this.sim = sim;
    this.sprites.clear();
    for (const o of this.overrides) this.sprites.setImage(o.id, o.img, o.ax, o.ay, o.k);
    const scene = buildScene(sim.world, this.files, this.sprites, this.rc);
    this.drawables = scene.drawables;
    this.flats = scene.flats;
    this.floor = new FloorCache(sim.world, this.cfg, this.files.terrain);
    this.lighting = new Lighting(sim.world, this.cfg.lighting);
    this.player = makeDrawable('player', [0, 0, 0, 1, 1, this.cfg.sortBox.playerHeight], (ctx, d, rc) => drawCharacter(ctx, this.pv, this.look, rc), { pad: 0 });
    this.drawables.push(this.player);
    const zoom = sim.scenario && sim.scenario.zoom;
    snapCamera(this.camera, sim.player.x, sim.player.y, zoom || this.cfg.zoom.default);
  }

  /** Snap the camera onto the player (after a teleport). */
  snapToPlayer() {
    snapCamera(this.camera, this.sim.player.x, this.sim.player.y);
  }

  /**
   * Match the canvas to its CSS size and the device pixel ratio.
   * @param {number} cssW
   * @param {number} cssH
   * @param {number} dpr
   * @returns {void}
   */
  resize(cssW, cssH, dpr) {
    const w = Math.max(1, Math.round(cssW * dpr)), h = Math.max(1, Math.round(cssH * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    if (dpr !== this.dpr) { this.dpr = dpr; this.sprites.clear(); if (this.floor) this.floor.invalidate(); }
    this.cssW = cssW; this.cssH = cssH;
  }

  /**
   * Draw a frame.
   * @param {number} alphaT interpolation between the last two simulation steps
   * @param {number} dt real seconds since the last frame
   * @param {number} [nowMs] for timing stats
   * @returns {void}
   */
  frame(alphaT, dt, nowMs) {
    const t0 = nowMs ?? 0;
    const sim = this.sim, p = sim.player, ctx = this.ctx, cam = this.camera, rc = this.rc;
    this.time += dt;
    this.sprites.frame++;
    const px = p.prevX + (p.x - p.prevX) * alphaT, py = p.prevY + (p.y - p.prevY) * alphaT;
    updateCamera(cam, px, py, dt, this.cssW || 1, this.cssH || 1, this.dpr);
    const hour = hourOfDay(sim.clock), tcfg = this.files.time;
    const darkness = 1 - daylight(hour, tcfg);
    rc.scale = cam.scale; rc.alphaT = alphaT; rc.time = this.time; rc.night = darkness;
    rc.focusDoor = sim.focus && sim.focus.kind === 'door' ? sim.focus.door : null;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = this.cfg.edgeOfWorld;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(cam.scale, 0, 0, cam.scale, cam.tx, cam.ty);
    ctx.imageSmoothingEnabled = true;
    viewRect(cam, 8, this.view);
    const view = this.view;
    this.stats.chunks = this.floor.draw(ctx, cam, view, Math.abs(cam.zoom - cam.targetZoom) < 1e-4);

    for (const f of this.flats) {
      if (f.u + 300 < view[0] || f.u - 300 > view[2] || f.v + 200 < view[1] || f.v - 200 > view[3]) continue;
      this.sprites.drawRec(ctx, f.rec, f.u, f.v, cam.scale);
    }
    const sh = this.cfg.shadow;
    softShadow(ctx, px, py, sh.character.rx, sh.character.ry, sh.color, sh.character.alpha);

    // The player's drawable.
    const pv = this.pv;
    pv.x = px; pv.y = py;
    pv.facing = lerpAngle(p.prevFacing, p.facing, alphaT);
    pv.mode = p.mode; pv.moving = p.moving; pv.idleTime = p.idleTime; pv.backwards = p.backwards;
    pv.phase = p.prevPhase + (p.phase - p.prevPhase) * alphaT;
    const sb = this.cfg.sortBox, r = p.r * sb.circleFactor;
    setBox(this.player, px - r, py - r, 0, px + r, py + r, sb.playerHeight);
    const pu = (px - py) * HW, pvv = (px + py) * HH;
    const R = this.player.rect;
    R[0] = pu - 26; R[2] = pu + 26; R[1] = pvv - 2.0 * ZP - 4; R[3] = pvv + 10;
    const pad = this.cfg.fade.playerPadPx;
    const pr = this.prect;
    pr[0] = R[0] - pad; pr[1] = R[1] - pad; pr[2] = R[2] + pad; pr[3] = R[3] + pad;
    const pb = this.pbox, B = this.player.box;
    for (let i = 0; i < 6; i++) pb[i] = B[i];

    // Collect what is on screen, refresh moving things, fade, sort, draw.
    const vis = this.visible;
    vis.length = 0;
    for (const d of this.drawables) {
      if (d.update) d.update(d, rc);
      const q = d.rect;
      if (q[2] < view[0] || q[0] > view[2] || q[3] < view[1] || q[1] > view[3]) continue;
      vis.push(d);
    }
    const place = playerPlace(sim.world, px, py);
    updateFades(vis, place, px, py, pb, pr, this.cfg.fade, dt);
    const sorter = this.sorter;
    sorter.reset();
    for (const d of vis) {
      const b = d.box, q = d.rect;
      sorter.add(b[0], b[1], b[2], b[3], b[4], b[5], q[0], q[1], q[2], q[3]);
    }
    const order = sorter.sort();
    let drawn = 0;
    for (let i = 0; i < order.length; i++) {
      const d = vis[order[i]];
      if (d.alpha <= 0.01) continue;
      ctx.globalAlpha = d.alpha;
      d.draw(ctx, d, rc);
      drawn++;
    }
    ctx.globalAlpha = 1;
    this.stats.drawables = this.drawables.length;
    this.stats.sorted = drawn;
    this.stats.pairs = sorter.pairsTested;

    this.lighting.draw(ctx, cam, darkness, goldenHour(hour, tcfg), { x: px, y: py }, place.inside);
    if (this.overlay) {
      ctx.setTransform(cam.scale, 0, 0, cam.scale, cam.tx, cam.ty);
      this.overlay(ctx, this, { px, py, vis, order });
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (nowMs !== undefined && typeof performance !== 'undefined') this.stats.ms = performance.now() - t0;
  }
}
