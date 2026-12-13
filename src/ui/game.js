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

export class Game {
  /**
   * @param {any} data game data
   * @param {{seed:string|null, scenario:string|null, zombies?:number|null}} opts
   * @param {{canvas: HTMLCanvasElement, input: import('./input.js').Input, hud?: any, audio?: any, settings?: any, overrides?: any[], onError: (e: unknown) => void, onFrame?: () => void}} ui
   */
  constructor(data, opts, ui) {
    this.data = data;
    this.ui = ui;
    this.opts = opts;
    this.sim = createSim(data, { seed: opts.seed || undefined, scenario: opts.scenario || 'start', zombies: opts.zombies ?? null });
    this.renderer = new Renderer(ui.canvas, data.files);
    this.renderer.overrides = ui.overrides || [];
    this.renderer.setSim(this.sim);
    this.input = ui.input;
    this.pendingInteract = false;
    this.pendingSneak = false;
    this.pendingAttack = false;
    this.pendingShove = false;
    this.pendingShout = false;
    this.hitPause = 0;
    this.deathShown = false;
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

  /** Paused by the player or a menu (speed 0)? */
  get paused() { return this.sim.clock.speedIndex === 0; }

  /**
   * Pause or resume. Returns true if now paused.
   * @param {boolean} [want]
   * @returns {boolean}
   */
  setPaused(want) {
    if (want === undefined || want !== this.paused) togglePause(this.sim.clock);
    if (this.paused) { this.input.clear(); this.pendingInteract = false; this.pendingSneak = false; this.pendingAttack = false; this.pendingShove = false; this.pendingShout = false; }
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
    if (m) aim = screenToGround(this.renderer.camera, m.x, m.y);
    stepSim(this.sim, {
      moveX: axes.x, moveY: axes.y, run: this.input.isHeld('run'), aim,
      interactPressed: this.pendingInteract, sneakPressed: this.pendingSneak,
      attackPressed: this.pendingAttack, shovePressed: this.pendingShove, shoutPressed: this.pendingShout,
    }, dt);
    this.pendingInteract = false;
    this.pendingSneak = false;
    this.pendingAttack = false;
    this.pendingShove = false;
    this.pendingShout = false;
  }

  /** Draw a frame and refresh the HUD. */
  render(alpha, dt) {
    for (const a of this.input.takePressed()) this.action(a);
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
    if (this.ui.onFrame) this.ui.onFrame();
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
}
