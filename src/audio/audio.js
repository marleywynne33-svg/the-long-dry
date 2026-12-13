/**
 * All sound, synthesised with Web Audio (no sound files). The audio context is created on the
 * first click or key press only, as Chrome requires. Volume buses: effects, ambience (wind,
 * cicadas by day, crickets by night), interface clicks and the sparse menu drone, under a master
 * gain with mute. Math.random is allowed here (noise only; never game state).
 */

export class AudioSystem {
  /**
   * @param {any} cfg data/audio.json
   * @param {any} settings live settings (volume, muted)
   */
  constructor(cfg, settings) {
    this.cfg = cfg;
    this.settings = settings;
    this.ctx = null;
    this.buses = null;
    this.amb = null;
    this.drone = null;
    this.wantDrone = false;
    this.nextChirp = 0;
    this.night = 0;
    this.indoors = false;
    this.forceMute = false;
  }

  /** Create the audio context (call from a click or key press). Safe to call repeatedly. */
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || /** @type {any} */ (window).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    const master = ctx.createGain();
    master.connect(ctx.destination);
    const bus = (name) => { const g = ctx.createGain(); g.connect(master); return g; };
    this.buses = { master, effects: bus(), ambience: bus(), interface: bus(), menu: bus() };
    // Effects heard through walls go through a low-pass first (src/audio/fight.js).
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = this.cfg.indoorMuffleHz; lp.connect(this.buses.effects);
    this.buses.muffled = lp;
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.apply();
    this.startAmbience();
    if (this.wantDrone) this.menuDrone(true);
  }

  /** Apply volume settings and mute. */
  apply() {
    if (!this.ctx) return;
    const s = this.settings, t = this.ctx.currentTime;
    const muted = s.muted || this.forceMute;
    this.buses.master.gain.setTargetAtTime(muted ? 0 : s.volume.master, t, 0.05);
    for (const k of ['effects', 'ambience', 'interface', 'menu']) this.buses[k].gain.setTargetAtTime(s.volume[k], t, 0.05);
  }

  /**
   * A looping white-noise source starting at a random point in the shared noise buffer.
   * @returns {AudioBufferSourceNode}
   */
  noiseSource() {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    src.loopStart = Math.random();
    return src;
  }

  /**
   * One short shaped burst of filtered noise.
   * @param {BiquadFilterType} type filter type
   * @param {number} freq filter frequency, Hz
   * @param {number} q filter Q
   * @param {number} dur seconds
   * @param {number} gain peak gain
   * @param {AudioNode} bus where it plays
   * @param {number} [pan] -1 left .. 1 right
   * @param {number} [when] seconds from now
   * @returns {void}
   */
  burst(type, freq, q, dur, gain, bus, pan = 0, when = 0) {
    const c = this.ctx, t = c.currentTime + when;
    const src = this.noiseSource();
    const f = c.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + Math.min(0.01, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    const p = c.createStereoPanner();
    p.pan.value = pan;
    src.connect(f); f.connect(g); g.connect(p); p.connect(bus);
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.05);
  }

  /**
   * A short pitched tone with a decay, gliding from f0 to f1.
   * @param {OscillatorType} wave
   * @param {number} f0 start frequency, Hz
   * @param {number} f1 end frequency, Hz
   * @param {number} dur seconds
   * @param {number} gain peak gain
   * @param {AudioNode} bus where it plays
   * @param {number} [when] seconds from now
   * @param {number} [pan] -1 left .. 1 right
   * @returns {void}
   */
  tone(wave, f0, f1, dur, gain, bus, when = 0, pan = 0) {
    const c = this.ctx, t = c.currentTime + when;
    const o = c.createOscillator();
    o.type = wave;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    const p = c.createStereoPanner();
    p.pan.value = pan;
    o.connect(g); g.connect(p); p.connect(bus);
    o.start(t); o.stop(t + dur + 0.05);
  }

  /**
   * Footstep on a surface.
   * @param {string} surface terrain step type
   * @param {string} mode walk | run | sneak
   * @returns {void}
   */
  footstep(surface, mode) {
    if (!this.ctx) return;
    const f = this.cfg.footsteps[surface] || this.cfg.footsteps.dirt;
    const k = (this.cfg.modeGain[mode] ?? 0.75) * (0.85 + Math.random() * 0.3);
    const fr = f.freq * (0.9 + Math.random() * 0.2), bus = this.buses.effects;
    switch (f.kind) {
      case 'crunch':
        this.burst('bandpass', fr, f.q, f.dur, f.gain * k, bus);
        this.burst('highpass', fr * 1.4, 0.7, f.dur * 0.6, f.gain * k * 0.5, bus, 0, 0.02);
        break;
      case 'knock':
        this.tone('sine', fr, fr * 0.7, f.dur, f.gain * k * 0.6, bus);
        this.burst('bandpass', fr * 4, 1.5, f.dur * 0.5, f.gain * k * 0.4, bus);
        break;
      case 'click':
        this.burst('highpass', fr, f.q, f.dur, f.gain * k, bus);
        break;
      case 'splash':
        this.burst('lowpass', fr, f.q, f.dur, f.gain * k, bus);
        break;
      default:
        this.burst('lowpass', fr, f.q, f.dur, f.gain * k, bus);
    }
  }

  /**
   * Door or gate sound.
   * @param {'open'|'close'|'blocked'} action
   * @param {'door'|'gate'} kind
   * @returns {void}
   */
  door(action, kind) {
    if (!this.ctx) return;
    const bus = this.buses.effects;
    if (action === 'blocked') { this.burst('lowpass', 300, 0.8, 0.12, 0.35, bus); return; }
    if (kind === 'gate') {
      this.tone('sawtooth', action === 'open' ? 900 : 700, action === 'open' ? 1250 : 520, 0.35, 0.05, bus);
      for (let i = 0; i < 3; i++) this.burst('bandpass', 2200 + i * 300, 4, 0.05, 0.12, bus, 0, 0.05 + i * 0.06);
      if (action === 'close') this.burst('bandpass', 1400, 3, 0.12, 0.3, bus, 0, 0.3);
      return;
    }
    if (action === 'open') {
      this.burst('bandpass', 3000, 3, 0.04, 0.25, bus);
      this.tone('sawtooth', 240, 380, 0.42, 0.035, bus, 0.04);
    } else {
      this.burst('lowpass', 420, 0.9, 0.22, 0.7, bus, 0, 0.2);
      this.tone('sine', 90, 55, 0.25, 0.4, bus, 0.2);
      this.burst('bandpass', 3200, 4, 0.03, 0.2, bus, 0, 0.23);
    }
  }

  /** Interface click. */
  click() {
    if (!this.ctx) return;
    this.tone('triangle', 1500, 900, 0.05, 0.12, this.buses.interface);
  }

  /**
   * Start the outdoor bed: wind and cicadas, faded by update() with the time of day.
   * @returns {void}
   */
  startAmbience() {
    const c = this.ctx;
    const wind = this.noiseSource();
    const wf = c.createBiquadFilter(); wf.type = 'lowpass'; wf.frequency.value = 500; wf.Q.value = 0.4;
    const wg = c.createGain(); wg.gain.value = 0;
    const lfo = c.createOscillator(); lfo.frequency.value = 0.07;
    const lfoG = c.createGain(); lfoG.gain.value = 260;
    lfo.connect(lfoG); lfoG.connect(wf.frequency);
    wind.connect(wf); wf.connect(wg);
    const cic = this.noiseSource();
    const cf = c.createBiquadFilter(); cf.type = 'bandpass'; cf.frequency.value = 5200; cf.Q.value = 6;
    const cg = c.createGain(); cg.gain.value = 0;
    const pulse = c.createGain(); pulse.gain.value = 0.5;
    const plfo = c.createOscillator(); plfo.type = 'square'; plfo.frequency.value = 28;
    const plfoG = c.createGain(); plfoG.gain.value = 0.45;
    plfo.connect(plfoG); plfoG.connect(pulse.gain);
    cic.connect(cf); cf.connect(pulse); pulse.connect(cg);
    const muffle = c.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = this.cfg.outdoorHz;
    wg.connect(muffle); cg.connect(muffle); muffle.connect(this.buses.ambience);
    const crickets = c.createGain(); crickets.gain.value = 0;
    crickets.connect(muffle);
    wind.start(); cic.start(); lfo.start(); plfo.start();
    this.amb = { wg, cg, crickets, muffle };
  }

  /**
   * Keep ambience in step with the world. Called every frame while playing.
   * @param {number} darkness 0 day .. 1 night
   * @param {boolean} indoors
   * @param {boolean} playing false on menus and while paused
   * @returns {void}
   */
  update(darkness, indoors, playing) {
    if (!this.ctx || !this.amb) return;
    const t = this.ctx.currentTime, a = this.cfg.ambience;
    const on = playing ? 1 : 0;
    this.amb.wg.gain.setTargetAtTime(a.wind * on, t, 0.6);
    this.amb.cg.gain.setTargetAtTime(a.cicadas * (1 - darkness) * on, t, 0.8);
    this.amb.crickets.gain.setTargetAtTime(a.crickets * darkness * on, t, 0.8);
    this.amb.muffle.frequency.setTargetAtTime(indoors ? this.cfg.indoorMuffleHz : this.cfg.outdoorHz, t, 0.3);
    if (playing && darkness > 0.2 && t > this.nextChirp) {
      for (let i = 0; i < 3; i++) this.chirp(t + i * 0.07);
      this.nextChirp = t + 0.6 + Math.random() * 0.9;
    }
  }

  /**
   * One cricket chirp.
   * @param {number} when AudioContext time
   * @returns {void}
   */
  chirp(when) {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = 4300 + Math.random() * 300;
    const g = c.createGain();
    g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(0.25, when + 0.01); g.gain.linearRampToValueAtTime(0, when + 0.045);
    const p = c.createStereoPanner(); p.pan.value = Math.random() * 1.6 - 0.8;
    o.connect(g); g.connect(p); p.connect(this.amb.crickets);
    o.start(when); o.stop(when + 0.06);
  }

  /**
   * Start or stop the sparse menu drone.
   * @param {boolean} on
   * @returns {void}
   */
  menuDrone(on) {
    this.wantDrone = on;
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    if (on && !this.drone) {
      const g = c.createGain(); g.gain.value = 0;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
      const oscs = [55, 82.4, 110.3].map((fr, i) => {
        const o = c.createOscillator(); o.type = i === 1 ? 'triangle' : 'sine'; o.frequency.value = fr; o.detune.value = i * 4;
        o.connect(f); o.start(); return o;
      });
      f.connect(g); g.connect(this.buses.menu);
      g.gain.setTargetAtTime(0.18, t, 1.5);
      this.drone = { g, oscs };
    } else if (!on && this.drone) {
      const d = this.drone;
      this.drone = null;
      d.g.gain.setTargetAtTime(0, t, 0.4);
      for (const o of d.oscs) o.stop(t + 2);
    }
  }

  /**
   * Silence everything while the tab is hidden (on top of the player's own mute).
   * @param {boolean} on
   * @returns {void}
   */
  setHiddenMute(on) {
    this.forceMute = on;
    this.apply();
  }
}
