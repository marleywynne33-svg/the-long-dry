/**
 * Sounds of Milestone 6's utilities, synthesised like the rest: rain on the roof and thunder, a generator's engine (louder the nearer
 * you are), a campfire's crackle, a servo pump's pull and a pot coming to the boil. The continuous ones are kept in step by
 * utilityLoop every frame. Random variation is sound only (src/audio may use Math.random).
 */
import { raining } from '../systems/weather.js';
import { generators } from '../systems/generator.js';
import { campfires, centreOf } from '../systems/fire.js';

const jitter = (a) => 1 + (Math.random() - 0.5) * a;

/**
 * Subscribe the one-off utility sounds to the simulation's event bus.
 * @param {any} audio AudioSystem
 * @param {any} bus
 * @returns {(() => void)[]} unsubscribers
 */
export function attachUtilitySounds(audio, bus) {
  const ok = () => !!audio.ctx;
  const fx = () => audio.buses.effects;
  return [
    bus.on('stormStarted', () => {
      if (!ok()) return;
      // Thunder: a low rumble that rolls.
      for (let i = 0; i < 3; i++) audio.burst('lowpass', 160 * jitter(0.4), 0.6, 1.8, 0.35, fx(), (Math.random() - 0.5) * 0.6, 0.4 + i * 0.9 * jitter(0.5));
      audio.tone('sine', 55, 38, 2.4, 0.18, fx(), 0.3);
    }),
    bus.on('fireLit', () => { if (ok()) audio.burst('bandpass', 700, 0.7, 0.5, 0.2, fx()); }),
    bus.on('fireFed', () => { if (ok()) { audio.burst('lowpass', 400, 1, 0.12, 0.2, fx()); audio.burst('bandpass', 1800, 2, 0.15, 0.12, fx(), 0, 0.1); } }),
    bus.on('waterBoiled', () => { if (ok()) for (let i = 0; i < 6; i++) audio.burst('bandpass', 500 * jitter(0.5), 4, 0.07, 0.1, fx(), 0, i * 0.12 * jitter(0.4)); }),
    bus.on('fuelPumped', (e) => {
      if (!ok()) return;
      const n = e.hand ? 4 : 2;
      for (let i = 0; i < n; i++) { audio.tone('sawtooth', 160 * jitter(0.2), 90, 0.18, 0.1, fx(), i * (e.hand ? 0.4 : 0.8)); audio.burst('bandpass', 900, 2, 0.12, 0.12, fx(), 0, i * (e.hand ? 0.4 : 0.8) + 0.05); }
    }),
    bus.on('generatorChanged', (e) => {
      if (!ok() || (e.kind !== 'genStart' && e.kind !== 'out')) return;
      // A pull-cord rattle and the engine catching, or it coughing out.
      if (e.kind === 'genStart') { for (let i = 0; i < 3; i++) audio.burst('bandpass', 600, 2, 0.1, 0.15, fx(), 0, i * 0.2); audio.tone('sawtooth', 50, 80, 0.6, 0.12, fx(), 0.6); } else audio.tone('sawtooth', 90, 35, 0.8, 0.12, fx());
    }),
  ];
}

/**
 * Every frame while playing: the rain bed, a generator's hum and a fire's crackle, each as loud as how near it is.
 * @param {any} audio
 * @param {any} sim
 * @param {boolean} playing
 * @param {boolean} indoors
 * @returns {void}
 */
export function utilityLoop(audio, sim, playing, indoors) {
  if (!audio.ctx || !sim.util) return;
  const c = audio.ctx, t = c.currentTime;
  let st = audio._util;
  if (!st) {
    const rain = audio.noiseSource(), rf = c.createBiquadFilter(); rf.type = 'highpass'; rf.frequency.value = 1400; rf.Q.value = 0.3;
    const rg = c.createGain(); rg.gain.value = 0; rain.connect(rf); rf.connect(rg); rg.connect(audio.buses.ambience); rain.start();
    const hum = c.createOscillator(); hum.type = 'sawtooth'; hum.frequency.value = 52;
    const hf = c.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 260;
    const hg = c.createGain(); hg.gain.value = 0; hum.connect(hf); hf.connect(hg); hg.connect(audio.buses.effects); hum.start();
    const cr = audio.noiseSource(), cf = c.createBiquadFilter(); cf.type = 'bandpass'; cf.frequency.value = 2600; cf.Q.value = 1.5;
    const cg = c.createGain(); cg.gain.value = 0; cr.connect(cf); cf.connect(cg); cg.connect(audio.buses.effects); cr.start();
    st = audio._util = { rg, hg, cg, hum, pop: 0 };
  }
  const p = sim.player;
  const rain = playing && raining(sim) ? (indoors ? 0.07 : 0.2) : 0;
  st.rg.gain.setTargetAtTime(rain, t, 0.8);
  let gen = 0;
  for (const { f } of generators(sim)) {
    if (!f.gen.on) continue;
    const g = centreOf(f), d = Math.hypot(g.x - p.x, g.y - p.y);
    gen = Math.max(gen, Math.max(0, 1 - d / 40));
  }
  st.hg.gain.setTargetAtTime(playing ? gen * gen * 0.16 : 0, t, 0.4);
  st.hum.frequency.setTargetAtTime(52 + Math.sin(t * 0.7) * 1.5, t, 0.2);
  let fire = 0;
  for (const { f } of campfires(sim)) {
    if (!f.fire.lit) continue;
    const g = centreOf(f), d = Math.hypot(g.x - p.x, g.y - p.y);
    fire = Math.max(fire, Math.max(0, 1 - d / 14));
  }
  st.pop -= 1;
  const flutter = 0.5 + 0.5 * Math.sin(t * 17) * Math.sin(t * 5.3);
  st.cg.gain.setTargetAtTime(playing ? fire * 0.06 * flutter : 0, t, 0.08);
}
