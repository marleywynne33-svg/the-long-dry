/**
 * A running game: owns the simulation, renderer, loop and input, and wires the event bus to the
 * HUD and audio. Turns key presses into simulation input once per step, handles pause, speed,
 * zoom and auto-pause when the tab is hidden.
 */
import { createSim, stepSim } from '../systems/sim.js';
import { createLoop } from '../core/loop.js';
import { speedMultiplier, setSpeed, togglePause } from '../core/time.js';
import { Renderer } from '../render/renderer.js';
import { zoomBy, screenToGround } from '../render/camera.js';

export class Game {
  /**
   * @param {any} data game data
   * @param {{seed:string|null, scenario:string|null}} opts
   * @param {{canvas: HTMLCanvasElement, input: import('./input.js').Input, hud?: any, audio?: any, settings?: any, overrides?: any[], onError: (e: unknown) => void, onFrame?: () => void}} ui
   */
  constructor(data, opts, ui) {
    this.data = data;
    this.ui = ui;
    this.sim = createSim(data, { seed: opts.seed || undefined, scenario: opts.scenario || 'start' });
    this.renderer = new Renderer(ui.canvas, data.files);
    this.renderer.overrides = ui.overrides || [];
    this.renderer.setSim(this.sim);
    this.input = ui.input;
    this.pendingInteract = false;
    this.pendingSneak = false;
    this.frameCount = 0;
    this.fps = 0;
    this._fpsT = 0; this._fpsN = 0;
    this.unsubs = [];
    const bus = this.sim.bus;
    if (ui.hud) this.unsubs.push(bus.on('message', (m) => ui.hud.log(m.text, m.tone)));
    if (ui.audio) {
      this.unsubs.push(bus.on('footstep', (e) => ui.audio.footstep(e.surface, e.mode)));
      this.unsubs.push(bus.on('door', (e) => ui.audio.door(e.action, e.door.kind)));
    }
    const eng = data.files.engine;
    this.loop = createLoop({
      stepDt: 1 / eng.stepHz,
      maxCatchUpSteps: eng.maxCatchUpSteps,
      maxFrameSeconds: eng.maxFrameSeconds,
      getSpeed: () => speedMultiplier(this.sim.clock, data.files.time),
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
    if (this.paused) { this.input.clear(); this.pendingInteract = false; this.pendingSneak = false; }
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
    }, dt);
    this.pendingInteract = false;
    this.pendingSneak = false;
  }

  /** Draw a frame and refresh the HUD. */
  render(alpha, dt) {
    for (const a of this.input.takePressed()) this.action(a);
    const wheel = this.input.takeWheel();
    if (wheel) zoomBy(this.renderer.camera, Math.pow(1 / this.data.files.render.zoom.wheelStep, wheel));
    const c = this.ui.canvas;
    const maxDpr = this.ui.settings ? this.ui.settings.maxPixelRatio : 2;
    this.renderer.resize(c.clientWidth, c.clientHeight, Math.max(1, Math.min(maxDpr, window.devicePixelRatio || 1)));
    this.renderer.frame(alpha, dt, performance.now());
    this.frameCount++;
    this._fpsT += dt; this._fpsN++;
    if (this._fpsT >= 0.5) { this.fps = this._fpsN / this._fpsT; this._fpsT = 0; this._fpsN = 0; }
    if (this.ui.hud) this.ui.hud.update(this);
    if (this.ui.onFrame) this.ui.onFrame();
  }
}
