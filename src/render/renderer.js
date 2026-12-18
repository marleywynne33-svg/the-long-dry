/**
 * Draws one frame: floor chunks, flat things, shadows, the depth-sorted pass (walls, furniture,
 * props, doors, characters, roofs) with fading, then night lighting and the debug overlay.
 * Reads simulation state only; never changes it.
 */
import { createCamera, updateCamera, viewRect, snapCamera } from './camera.js';
import { SpriteBank } from './sprites.js';
import { drawTraps } from './trapdraw.js';
import { drawFlames, drawLeads, drawGloom, drawRain, fireLights } from './firedraw.js';
import { drawGhost } from './ghostdraw.js';
import { FloorCache } from './floor.js';
import { buildScene, addFurniture, rebuildEdges } from './scene.js';
import { DepthSorter } from './depthsort.js';
import { updateFades, playerPlace } from './fade.js';
import { Lighting } from './lighting.js';
import { drawCharacter } from './character.js';
import { makeDrawable } from './drawable.js';
import { hourOfDay, daylight, goldenHour } from '../core/time.js';
import { playerView, syncZombies, placeBody } from './actors.js';
import { addBloodMark, addImpact, drawStrikes, drawGround, drawWarnings, dimOutsideView, drawScreenOverlays } from './effects.js';
import { upperItemDrawables } from './floordraw.js';
import { dripBlood, drawDrips, drawBodyDim } from './bodyfx.js';
import { drawThrowAim, drawProjectiles, torchShape } from './throwdraw.js';
import { torchBrightness } from '../systems/torch.js';
import { IconBank } from './icons.js';
import { rgba } from './color.js';

const HW = 32, HH = 16;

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
    /** Item icons for lures in flight. */
    this.icons = new IconBank(this.cfg.spriteOverrides);
    /** Ground point the player is aiming a throw at while G is held, or null (set by the game). */
    this.throwAim = null;
    this.sorter = new DepthSorter(1024);
    this.camera = createCamera(this.cfg, 0, 0);
    this.view = new Float64Array(4);
    this.visible = [];
    this.warmCursor = 0;
    this.time = 0;
    this.dpr = 1;
    this.stats = { drawables: 0, sorted: 0, pairs: 0, chunks: 0, ms: 0 };
    this.overlay = null;
    /** @type {{id:string, img:any, ax:number, ay:number, k:number}[]} PNG art loaded by main.js */
    this.overrides = [];
    this.look = files.player.appearance;
    this.pv = { x: 0, y: 0, facing: 0, mode: 'walk', moving: false, phase: 0, idleTime: 0, backwards: false, mem: null };
    /** Set by the game: 0..1 darkened screen edge (low health) and 0..1 fade to black (death). */
    this.lowHealth = 0;
    this.deathFade = 0;
    /** Screen shake: seconds left and strength in CSS px (0 when the setting is off). */
    this.shake = { t: 0, amp: 0 };
    this.revealAll = false;
    this.pbox = [0, 0, 0, 0, 0, 0];
    this.prect = [0, 0, 0, 0];
    this.rc = {
      outline: this.cfg.outline, lw: 1.1, scale: 1, night: 0, alphaT: 0, time: 0,
      sprites: this.sprites, barricadeCfg: files.barricades, roomLit: (r) => (this.lighting ? this.lighting.roomLit(r) : false), focusDoor: null,
      // A shelf or fridge that has been searched and emptied is drawn bare (its emptyVariant recipe).
      bare: (f) => { const c = this.sim && this.sim.containers.get('f:' + f.id); return !!c && c.searched && c.items.length === 0; },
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
    this.lighting.torchCfg = this.files.gear.torch;
    this.player = makeDrawable('player', [0, 0, 0, 1, 1, this.cfg.sortBox.playerHeight], (ctx, d, rc) => drawCharacter(ctx, this.pv, this.look, rc), { pad: 0 });
    this.drawables.push(this.player);
    this.pv.mem = null;
    this.zombieDrawables = new Map();
    this.fx = { marks: [], count: 0, impacts: [], drips: [], dripCount: 0, lastDrip: -1e9, vignette: null, fadeMax: this.files.combat.death.fadeMax };
    const feel = this.files.combat.feel;
    sim.bus.on('hit', (e) => { addBloodMark(this.fx, e, feel.bloodMarks); addImpact(this.fx, e, this.time); });
    sim.bus.on('playerHit', (e) => { if (!e.god) addBloodMark(this.fx, { x: sim.player.x, y: sim.player.y, dx: 0, dy: 0, kind: 'zombie' }, feel.bloodMarks); });
    // Things built or taken down while you play are drawn at once: edges (walls, fences, doors) are made again for their patch of ground, furniture gets a drawable.
    const onBuilt = (e) => this.builtChanged(e);
    sim.bus.on('built', onBuilt); sim.bus.on('builtGone', onBuilt);
    const zoom = sim.scenario && sim.scenario.zoom;
    snapCamera(this.camera, sim.player.x, sim.player.y, zoom || this.cfg.zoom.default, (sim.player.z || 0) * (sim.world.storey || 2.7));
  }

  /**
   * Something was built or taken down: show it.
   * @param {any} e {box, edge, furniture}
   * @returns {void}
   */
  builtChanged(e) {
    if (!e.box) { this.lastGone = true; return; }
    if (e.edge) {
      const r = [Math.floor(e.box[0]) - 1, Math.floor(e.box[1]) - 1, Math.ceil(e.box[2]) + 1, Math.ceil(e.box[3]) + 1];
      this.drawables = rebuildEdges(this.drawables, this.sim.world, this.files, this.sprites, this.rc, r, e.z || 0);
    } else if (e.furniture !== undefined) {
      addFurniture(this.sim.world.furniture[e.furniture], this.files, this.sprites, this.rc, this.cfg.fade, this.drawables, this.flats);
    }
  }

  /** Snap the camera onto the player (after a teleport). */
  snapToPlayer() {
    // A jump to somewhere new: paint the whole of the first view at once.
    if (this.floor) this.floor.warm = false;
    const p = this.sim.player;
    snapCamera(this.camera, p.x, p.y, undefined, p.stair >= 0 ? p.h : (p.z || 0) * (this.sim.world.storey || 2.7));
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
    const pv = this.pv;
    playerView(pv, sim, alphaT, dt);
    const px = pv.x, py = pv.y, ph = pv.h || 0;
    updateCamera(cam, px, py, dt, this.cssW || 1, this.cssH || 1, this.dpr, ph);
    // The mouse points at the floor you are on (Milestone 6B).
    cam.floorH = ph;
    if (this.shake.t > 0) {
      this.shake.t = Math.max(0, this.shake.t - dt);
      const a = this.shake.amp * this.dpr * (this.shake.t / Math.max(0.001, this.files.combat.feel.shakeSeconds));
      cam.tx += Math.round(Math.sin(this.time * 91) * a); cam.ty += Math.round(Math.cos(this.time * 77) * a);
    }
    const hour = hourOfDay(sim.clock), tcfg = this.files.time;
    const darkness = 1 - daylight(hour, tcfg);
    rc.scale = cam.scale; rc.alphaT = alphaT; rc.time = this.time; rc.night = darkness;
    rc.focusDoor = sim.focus && sim.focus.kind !== 'item' ? sim.focus.door : null;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = this.cfg.edgeOfWorld;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(cam.scale, 0, 0, cam.scale, cam.tx, cam.ty);
    ctx.imageSmoothingEnabled = true;
    viewRect(cam, 8, this.view);
    const view = this.view;
    this.sprites.view = view;
    this.stats.chunks = this.floor.draw(ctx, cam, view, Math.abs(cam.zoom - cam.targetZoom) < 1e-4, dt < 0.03);

    for (const f of this.flats) {
      if (f.u + 300 < view[0] || f.u - 300 > view[2] || f.v + 200 < view[1] || f.v - 200 > view[3]) continue;
      this.sprites.drawRec(ctx, f.rec, f.u, f.v, cam.scale);
    }
    dripBlood(this.fx, sim);
    drawGround(ctx, this.fx, sim, rc);
    drawDrips(ctx, this.fx);
    drawTraps(ctx, sim, view);
    drawLeads(ctx, sim, view);
    dimOutsideView(ctx, sim, px, py, pv.facing, view, ph);
    syncZombies(this, sim, alphaT, dt);
    // Shadows under people on the ground floor go on the ground now; anyone higher up has theirs drawn on their floor below them.
    if (!p.sleep && ph < 0.05) this.shadow(ctx, cam, px, py, 1);
    for (const d of this.zombieDrawables.values()) if (d.vis > 0.02 && (d.view.h || 0) < 0.05 && d.view.action !== 'dead' && d.view.action !== 'down') this.shadow(ctx, cam, d.view.x, d.view.y, d.vis);
    ctx.setTransform(cam.scale, 0, 0, cam.scale, cam.tx, cam.ty);
    drawWarnings(ctx, sim, this.zombieDrawables);
    drawStrikes(ctx, this.fx, sim, this.time, pv);

    // The player's drawable.
    placeBody(this.player, pv, p.r);
    const R = this.player.rect;
    const pad = this.cfg.fade.playerPadPx;
    const pr = this.prect;
    pr[0] = R[0] - pad; pr[1] = R[1] - pad; pr[2] = R[2] + pad; pr[3] = R[3] + pad;
    const pb = this.pbox, B = this.player.box;
    for (let i = 0; i < 6; i++) pb[i] = B[i];

    // Collect what is on screen, refresh moving things, fade, sort, draw.
    const vis = this.visible;
    vis.length = 0;
    // Things lying upstairs, and shadows under people up there, are sorted with the upper floor (Milestone 6B).
    const ups = sim.world.levels[1] ? upperItemDrawables(this, sim, rc, view) : null;
    for (const d of ups ? this.drawables.concat(ups) : this.drawables) {
      if (d.update) d.update(d, rc);
      const q = d.rect;
      if (q[2] < view[0] || q[0] > view[2] || q[3] < view[1] || q[1] > view[3]) continue;
      vis.push(d);
    }
    const place = playerPlace(sim.world, px, py, p.z || 0, p.stair ?? -1, ph);
    updateFades(vis, place, px, py, pb, pr, this.cfg.fade, dt);
    const sorter = this.sorter;
    sorter.reset();
    for (const d of vis) {
      const b = d.box, q = d.rect;
      sorter.add(b[0], b[1], b[2], b[3], b[4], b[5], q[0], q[1], q[2], q[3]);
    }
    const order = sorter.sort();
    this.lastOrder = order;
    let drawn = 0;
    for (let i = 0; i < order.length; i++) {
      const d = vis[order[i]];
      const a = d.vis === undefined ? d.alpha : d.alpha * d.vis;
      if (a <= 0.01) continue;
      ctx.globalAlpha = a;
      d.draw(ctx, d, rc);
      drawn++;
    }
    ctx.globalAlpha = 1;
    if (dt < this.cfg.warmMaxFrameSeconds) this.warmAhead(view, cam.scale);
    this.stats.drawables = this.drawables.length;
    this.stats.sorted = drawn;
    this.stats.pairs = sorter.pairsTested;

    ctx.setTransform(cam.scale, 0, 0, cam.scale, cam.tx, cam.ty);
    drawProjectiles(ctx, sim, this.icons, cam.scale);
    drawFlames(ctx, sim, view, this.time);
    if (this.ghost) drawGhost(ctx, this.ghost);
    const lit = darkness > 0.01 ? torchBrightness(sim, this.time) : 0;
    const torch = lit > 0 ? { ...torchShape(sim, px, py, pv.facing, ph), strength: lit } : null;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const storm = drawGloom(ctx, sim, this.canvas.width, this.canvas.height);
    this.lighting.draw(ctx, cam, darkness, goldenHour(hour, tcfg), { x: px, y: py, h: ph, torch }, place.inside, darkness > 0.01 ? fireLights(sim, this.files.utilities.campfire, this.time) : null, place.onStair ? -1 : place.level);
    drawRain(ctx, storm, this.time, this.canvas.width, this.canvas.height, this.dpr);
    if (this.throwAim) {
      ctx.setTransform(cam.scale, 0, 0, cam.scale, cam.tx, cam.ty);
      drawThrowAim(ctx, sim, this.throwAim, px, py, cam.scale);
    }
    if (this.overlay) {
      ctx.setTransform(cam.scale, 0, 0, cam.scale, cam.tx, cam.ty);
      this.overlay(ctx, this, { px, py, vis, order });
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawBodyDim(ctx, sim, this.canvas.width, this.canvas.height);
    drawScreenOverlays(ctx, this.fx, this.canvas.width, this.canvas.height, this.lowHealth, this.deathFade);
    if (nowMs !== undefined && typeof performance !== 'undefined') this.stats.ms = performance.now() - t0;
  }

  /**
   * On a frame with time to spare, paint the pictures of things just outside the view (walls, furniture, props),
   * a few a frame, so they are ready when you walk to them.
   * @param {Float64Array|number[]} view [u0,v0,u1,v1] world px
   * @param {number} scale device px per world px
   * @returns {void}
   */
  warmAhead(view, scale) {
    const m = this.cfg.warmMarginPx;
    let left = this.cfg.warmBakesPerFrame;
    const ds = this.drawables, t0 = performance.now(), budget = this.cfg.warmBudgetMs;
    const n = ds.length, start = this.warmCursor % n;
    for (let k = 0; k < n && left > 0; k++) {
      const d = ds[(start + k) % n], q = d.rect;
      if (!d.rec || q[2] < view[0] - m || q[0] > view[2] + m || q[3] < view[1] - m || q[1] > view[3] + m) continue;
      // A big picture comes in strips: keep going on it until it is all painted or the frame's time is spent.
      while (left > 0 && this.sprites.warm(d.rec, scale)) { left--; if (performance.now() - t0 > budget) { left = 0; break; } }
      this.warmCursor = start + k + 1;
    }
    if (left === this.cfg.warmBakesPerFrame) this.warmCursor = 0;
  }

  /**
   * A soft shadow under a standing character (one cached gradient for everyone).
   * @param {CanvasRenderingContext2D} ctx
   * @param {any} cam
   * @param {number} x
   * @param {number} y
   * @param {number} alpha
   * @param {number} [h] height of the floor it falls on (metres)
   * @returns {void}
   */
  shadow(ctx, cam, x, y, alpha, h = 0) {
    const sh = this.cfg.shadow, c = sh.character;
    const R = Math.max(c.rx, c.ry) * HW * Math.SQRT2;
    if (!this.shadowGrad) {
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
      g.addColorStop(0, rgba(sh.color, c.alpha)); g.addColorStop(0.6, rgba(sh.color, c.alpha * 0.85)); g.addColorStop(1, rgba(sh.color, 0));
      this.shadowGrad = g;
    }
    const u = (x - y) * HW, v = (x + y) * HH - h * 32;
    ctx.setTransform(cam.scale, 0, 0, cam.scale * 0.5 * (c.ry / c.rx || 1), cam.tx + u * cam.scale, cam.ty + v * cam.scale);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = this.shadowGrad;
    ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }

  /**
   * Start a screen shake (does nothing if the setting is off).
   * @param {number} amp CSS px
   * @param {number} seconds
   * @returns {void}
   */
  shakeScreen(amp, seconds) {
    this.shake.amp = Math.max(this.shake.amp * (this.shake.t > 0 ? 1 : 0), amp);
    this.shake.t = seconds;
  }
}
