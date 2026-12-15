/**
 * A running game: owns the simulation, renderer, loop and input, and wires the event bus to the
 * HUD and audio. Turns key presses into simulation input once per step, handles pause, speed,
 * zoom and auto-pause when the tab is hidden.
 */
import { createSim, stepSim } from '../systems/sim.js';
import { createLoop } from '../core/loop.js';
import { speedMultiplier, setSpeed, togglePause, dropToNormalSpeed } from '../core/time.js';
import { Renderer } from '../render/renderer.js';
import { zoomBy, screenToGround } from '../render/camera.js';
import { attachFightSounds, bodySounds } from '../audio/fight.js';
import { attachItemSounds } from '../audio/items.js';
import { attachBuildingSounds } from '../audio/building.js';
import { attachBodySounds, bodyLoop } from '../audio/body.js';
import { attachUtilitySounds } from '../audio/utilities.js';
import { countCrossings } from '../world/lineofsight.js';
import { IconBank } from '../render/icons.js';

export class Game {
  /**
   * @param {any} data game data
   * @param {{seed:string|null, scenario:string|null, zombies?:number|null, loot?:string|null, sim?:any, slot?:number|null, permadeath?:boolean, id?:string, owns?:boolean}} opts
   * @param {{canvas: HTMLCanvasElement, input: import('./input.js').Input, hud?: any, audio?: any, settings?: any, overrides?: any[], onError: (e: unknown) => void, onFrame?: () => void}} ui
   */
  constructor(data, opts, ui) {
    this.data = data;
    this.ui = ui;
    this.opts = opts;
    // A loaded game brings its own simulation (opts.sim); a slot of 1 to 3 means it saves itself there.
    this.slot = opts.slot ?? null;
    this.permadeath = opts.permadeath ?? true;
    /** Who this game is, so one game never takes another's backup. */
    this.id = opts.id || 'game-' + (opts.seed || 'x') + '-' + Date.now().toString(36);
    /** True once this game has written its own save into its slot. */
    this.owns = !!opts.owns;
    /** The save number this game last wrote or loaded (src/save/saves.js uses it to notice another tab saving the same game). */
    this.saveSeq = opts.saveSeq;
    this.sim = opts.sim || createSim(data, { seed: opts.seed || undefined, scenario: opts.scenario || (opts.mapId === 'homestead' ? 'start' : 'new_town'), zombies: opts.zombies ?? null, loot: opts.loot || null, infection: opts.infection || null, power: opts.power ?? null, water: opts.water ?? null, mapId: opts.mapId || undefined });
    this.renderer = new Renderer(ui.canvas, data.files);
    this.renderer.overrides = ui.overrides || [];
    this.renderer.setSim(this.sim);
    this.input = ui.input;
    this.pendingInteract = false;
    this.pendingSneak = false;
    this.pendingAttack = false;
    this.pendingShove = false;
    this.pendingShout = false;
    /** Commands from the inventory windows and menus, sent with the next step. */
    this.commands = [];
    /** G held: aiming a throw; let go to throw at the ground under the mouse. T: the torch. */
    this.aimingThrow = false;
    this.pendingThrow = null;
    this.pendingTorch = false;
    /** What the mouse points at (ui/picker.js), so E acts on it when it is in reach. */
    this.useTarget = null;
    this.icons = new IconBank(data.files.render.spriteOverrides);
    this.hitPause = 0;
    this.deathShown = false;
    /** Time the last simulation step took (debug panel and tools/perf.mjs). */
    this.stats = { stepMs: 0 };
    /** Called once the death fade has finished (main.js shows the death screen). */
    this.onDeath = null;
    this.frameCount = 0;
    this.fps = 0;
    this._fpsT = 0; this._fpsN = 0;
    this.unsubs = [];
    const bus = this.sim.bus;
    if (ui.hud) this.unsubs.push(bus.on('message', (m) => ui.hud.log(m.text, m.tone)));
    const feel = data.files.combat.feel;
    const shake = (amp) => { if (!ui.settings || ui.settings.screenShake !== false) this.renderer.shakeScreen(amp, feel.shakeSeconds); };
    this.unsubs.push(bus.on('hit', (e) => { if (e.kind !== 'shove') { this.hitPause = feel.hitPauseMs / 1000; shake(feel.shake * (e.head ? 1.4 : 1)); } }));
    this.unsubs.push(bus.on('playerHit', (e) => { if (!e.god) shake(feel.shake * 0.8); }));
    if (ui.audio) {
      this.unsubs.push(...attachFightSounds(ui.audio, bus, (x, y) => this.locateSound(x, y)));
      this.unsubs.push(...attachItemSounds(ui.audio, bus, (x, y) => this.locateSound(x, y)));
      this.unsubs.push(...attachBuildingSounds(ui.audio, bus, (x, y) => this.locateSound(x, y)));
      this.unsubs.push(...attachBodySounds(ui.audio, bus));
      this.unsubs.push(...attachUtilitySounds(ui.audio, bus));
      this.unsubs.push(bus.on('footstep', (e) => ui.audio.footstep(e.surface, e.mode)));
      this.unsubs.push(bus.on('door', (e) => ui.audio.door(e.action, e.door.kind)));
    }
    const eng = data.files.engine;
    this.loop = createLoop({
      stepDt: 1 / eng.stepHz,
      maxCatchUpSteps: eng.maxCatchUpSteps,
      maxFrameSeconds: eng.maxFrameSeconds,
      getSpeed: () => (this.hitPause > 0 ? 0 : speedMultiplier(this.sim.clock, data.files.time)),
      step: (dt) => this.step(dt),
      render: (alpha, dt) => this.render(alpha, dt),
      now: () => performance.now(),
      requestFrame: (cb) => requestAnimationFrame(cb),
      onError: ui.onError,
    });
  }

  /** Start the frame loop. */
  start() { this.loop.start(); }

  /** Stop the loop and unhook from the event bus (the game is being thrown away). */
  stop() {
    this.loop.stop();
    for (const u of this.unsubs) u();
    this.unsubs = [];
  }

  /**
   * Queue a command for the simulation (systems/commands.js). Ignored while paused, like keys.
   * @param {any} cmd
   * @returns {void}
   */
  command(cmd) {
    if (!this.paused) { this.commands.push(cmd); return; }
    // Say so, rather than doing nothing without a word.
    if (this.ui.hud) this.ui.hud.log(this.data.files.text.inventory.paused);
  }

  /** Paused by the player or a menu (speed 0)? */
  get paused() { return this.sim.clock.speedIndex === 0; }

  /**
   * Pause or resume. Returns true if now paused.
   * @param {boolean} [want]
   * @returns {boolean}
   */
  setPaused(want) {
    if (want === undefined || want !== this.paused) togglePause(this.sim.clock);
    if (this.paused) { this.input.clear(); this.commands.length = 0; this.aimingThrow = false; this.pendingThrow = null; this.pendingTorch = false; this.pendingInteract = false; this.pendingSneak = false; this.pendingAttack = false; this.pendingShove = false; this.pendingShout = false; }
    return this.paused;
  }

  /**
   * Handle one action pressed by the player (from Input). Returns true if it was used.
   * @param {string} action
   * @returns {boolean}
   */
  action(action) {
    const t = this.data.files.time, cam = this.renderer.camera, z = this.data.files.render.zoom;
    switch (action) {
      // While paused nothing happens in the world, and nothing is saved up for later.
      case 'interact': if (!this.paused) this.pendingInteract = true; return true;
      case 'sneak': if (!this.paused) this.pendingSneak = true; return true;
      case 'attack': if (!this.paused) this.pendingAttack = true; return true;
      case 'shove': if (!this.paused) this.pendingShove = true; return true;
      case 'shout': if (!this.paused) this.pendingShout = true; return true;
      case 'throw': if (!this.paused) this.aimingThrow = true; return true;
      case 'torch': if (!this.paused) this.pendingTorch = true; return true;
      case 'pause': {
        const p = this.setPaused();
        if (this.ui.hud) this.ui.hud.flashSpeed();
        return p || true;
      }
      case 'speed1': case 'speed2': case 'speed3':
        setSpeed(this.sim.clock, Number(action.slice(-1)), t);
        if (this.ui.hud) this.ui.hud.flashSpeed();
        return true;
      case 'zoomIn': zoomBy(cam, z.keyStep); return true;
      case 'zoomOut': zoomBy(cam, 1 / z.keyStep); return true;
      default: return false;
    }
  }

  /** One fixed simulation step. Presses are consumed by the first step after them. */
  step(dt) {
    const axes = this.input.moveAxes();
    let aim = null;
    const m = this.input.mouse;
    if (m) aim = this.zombieUnder(m.x, m.y) || screenToGround(this.renderer.camera, m.x, m.y);
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
    stepSim(this.sim, {
      moveX: axes.x, moveY: axes.y, run: this.input.isHeld('run'), aim,
      interactPressed: this.pendingInteract, sneakPressed: this.pendingSneak,
      attackPressed: this.pendingAttack, shovePressed: this.pendingShove, shoutPressed: this.pendingShout,
      commands: this.commands.length ? this.commands.splice(0) : undefined, useTarget: this.useTarget,
      throwAt: this.pendingThrow, torchPressed: this.pendingTorch,
    }, dt);
    this.pendingThrow = null;
    this.pendingTorch = false;
    this.pendingInteract = false;
    this.pendingSneak = false;
    this.pendingAttack = false;
    this.pendingShove = false;
    this.pendingShout = false;
    if (t0) this.stats.stepMs = performance.now() - t0;
  }

  /** Draw a frame and refresh the HUD. */
  render(alpha, dt) {
    for (const a of this.input.takePressed()) this.action(a);
    this.updateThrowAim();
    const wheel = this.input.takeWheel();
    if (wheel) zoomBy(this.renderer.camera, Math.pow(1 / this.data.files.render.zoom.wheelStep, wheel));
    const c = this.ui.canvas;
    const maxDpr = this.ui.settings ? this.ui.settings.maxPixelRatio : 2;
    this.renderer.resize(c.clientWidth, c.clientHeight, Math.max(1, Math.min(maxDpr, window.devicePixelRatio || 1)));
    if (this.hitPause > 0) this.hitPause = Math.max(0, this.hitPause - dt);
    this.updateScreenState();
    this.renderer.frame(alpha, dt, performance.now());
    this.frameCount++;
    this._fpsT += dt; this._fpsN++;
    if (this._fpsT >= 0.5) { this.fps = this._fpsN / this._fpsT; this._fpsT = 0; this._fpsN = 0; }
    if (this.ui.hud) this.ui.hud.update(this);
    if (this.ui.audio) {
      bodySounds(this.ui.audio, this.sim.player, this.data.files.combat, dt, !this.paused && this.input.enabled);
      bodyLoop(this.ui.audio, this.sim.player, dt, !this.paused && this.input.enabled);
    }
    if (this.ui.onFrame) this.ui.onFrame();
  }

  /** While G is held, show where a throw would land; when it is let go, throw there. */
  updateThrowAim() {
    const m = this.input.mouse;
    const aim = m ? screenToGround(this.renderer.camera, m.x, m.y) : null;
    if (this.aimingThrow && !this.input.isHeld('throw')) {
      this.aimingThrow = false;
      if (aim && !this.paused) this.pendingThrow = aim;
    }
    this.renderer.throwAim = this.aimingThrow && aim ? aim : null;
  }

  /** Darkened edges at low health; after death, the fade to black and then the death screen. */
  updateScreenState() {
    const p = this.sim.player, c = this.data.files.combat;
    const r = this.renderer;
    r.lowHealth = !p.dead && p.health < c.health.lowAt ? 0.35 + 0.65 * (1 - p.health / c.health.lowAt) : 0;
    if (!p.dead) { r.deathFade = 0; return; }
    if (this.sim.clock.speedIndex > 1) dropToNormalSpeed(this.sim.clock);
    const t = this.sim.time - p.deadAt - c.death.feedSeconds;
    r.deathFade = Math.max(0, Math.min(1, t / c.death.fadeSeconds));
    if (r.deathFade >= 1 && !this.deathShown) {
      this.deathShown = true;
      if (this.onDeath) this.onDeath();
    }
  }

  /**
   * Where a sound at (x, y) is for the player's ears: louder nearer, panned by where it is on
   * screen, quieter and muffled for each wall or closed door in between.
   * @param {number} x
   * @param {number} y
   * @returns {{gain:number, pan:number, muffled:boolean}}
   */
  locateSound(x, y) {
    const p = this.sim.player, a = this.data.files.audio;
    const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy);
    if (d > a.hearingRadius) return { gain: 0, pan: 0, muffled: false };
    const walls = d > 0.5 ? countCrossings(this.sim.world, p.x, p.y, x, y, 'sound', 0, null, 3) : 0;
    const gain = Math.pow(1 - d / a.hearingRadius, 1.3) * Math.pow(this.data.files.noise.wallFactor, walls);
    return { gain, pan: Math.max(-1, Math.min(1, (dx - dy) / 10)), muffled: walls > 0 };
  }

  /**
   * The ground point of a zombie whose drawn body is under the mouse (CSS px), so clicking on a
   * zombie aims at it rather than at the ground behind it. Only zombies the player can see count.
   * @param {number} mx
   * @param {number} my
   * @returns {{x:number, y:number}|null}
   */
  zombieUnder(mx, my) {
    const c = this.renderer.camera;
    const u = (mx * c.dpr - c.tx) / c.scale, v = (my * c.dpr - c.ty) / c.scale;
    let best = null, bd = Infinity;
    for (const z of this.sim.zombies) {
      if (!z.seenByPlayer || z.state === 'dead') continue;
      const zu = (z.x - z.y) * 32, zv = (z.x + z.y) * 16;
      const top = z.state === 'down' ? zv - 22 : zv - 62;
      if (u < zu - 18 || u > zu + 18 || v < top || v > zv + 8) continue;
      const d = Math.abs(u - zu) + Math.abs(v - (zv - 25));
      if (d < bd) { bd = d; best = { x: z.x, y: z.y }; }
    }
    return best;
  }
}
