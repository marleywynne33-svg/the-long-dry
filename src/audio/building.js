/**
 * Sounds of building and barricading (Milestone 6), synthesised like the rest: hammer blows while a plank or sheet goes up,
 * the crack and clatter of a plank giving way under a zombie, planks coming off, sawing. The blows near you come from the
 * action itself; a plank falling comes from where it happened. Random variation is sound only (src/audio may use Math.random).
 */

const jitter = (a) => 1 + (Math.random() - 0.5) * a;

/**
 * Subscribe the building sounds to the simulation's event bus.
 * @param {any} audio AudioSystem
 * @param {any} bus
 * @param {(x: number, y: number) => {gain:number, pan:number, muffled:boolean}} locate
 * @returns {(() => void)[]} unsubscribers
 */
export function attachBuildingSounds(audio, bus, locate) {
  const ok = () => !!audio.ctx;
  const near = () => audio.buses.effects;
  const hammer = (o, n, gap, delay = 0, gain = 0.2) => { for (let i = 0; i < n; i++) { audio.burst('bandpass', 1700 * jitter(0.25), 3, 0.05, gain, o, (Math.random() - 0.5) * 0.2, delay + i * gap * jitter(0.25)); audio.tone('triangle', 240 * jitter(0.2), 120, 0.06, gain * 0.35, o, delay + i * gap); } };
  return [
    bus.on('actionStart', (e) => {
      if (!ok()) return;
      if ((e.kind === 'barricade' || e.kind === 'unbar' || e.kind === 'build') && !e.silent) hammer(near(), Math.max(3, Math.round(e.dur / 0.55)), 0.55, 0.2);
      else if (e.kind === 'dismantle' || e.kind === 'craft') for (let i = 0; i < Math.max(3, Math.round(e.dur / 0.35)); i++) audio.burst('bandpass', 1100 * jitter(0.4), 1.6, 0.14, 0.1, near(), (Math.random() - 0.5) * 0.3, 0.1 + i * 0.35 * jitter(0.3));
    }),
    bus.on('plankFell', (e) => {
      if (!ok()) return;
      const pl = locate(e.x, e.y);
      if (pl.gain <= 0.01) return;
      const o = pl.muffled ? audio.buses.muffled : audio.buses.effects;
      // A sharp crack, then wood clattering down.
      audio.burst('highpass', 2800, 0.8, 0.07, 0.5 * pl.gain, o, pl.pan);
      audio.tone('sawtooth', 260 * jitter(0.1), 110, 0.12, 0.12 * pl.gain, o, 0.02);
      for (let i = 0; i < 4 * e.n; i++) audio.burst('bandpass', 900 * jitter(0.6), 2, 0.05, 0.16 * pl.gain, o, pl.pan, 0.1 + i * 0.07 * jitter(0.5));
    }),
    bus.on('barricadeOff', () => { if (ok()) { audio.burst('bandpass', 1400, 1.2, 0.25, 0.14, near(), 0); audio.tone('sawtooth', 200, 140, 0.15, 0.06, near(), 0.05); } }),
  ];
}
