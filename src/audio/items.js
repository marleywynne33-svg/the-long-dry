/**
 * Sounds for handling things (Milestone 3): rummaging through a cupboard, setting something down,
 * opening a tin, eating, drinking, a torch switch, and a thrown bottle smashing or a can clattering
 * where it lands. All synthesised; the landing sounds come from where they happen.
 */

const jitter = (a) => 1 + (Math.random() - 0.5) * a;

/**
 * Subscribe item sounds to the simulation's event bus.
 * @param {any} audio AudioSystem
 * @param {any} bus
 * @param {(x: number, y: number) => {gain:number, pan:number, muffled:boolean}} locate
 * @returns {(() => void)[]} unsubscribers
 */
export function attachItemSounds(audio, bus, locate) {
  const near = { gain: 1, pan: 0, muffled: false };
  const play = (pl, fn) => { if (!audio.ctx || pl.gain <= 0.01) return; fn(pl, pl.muffled ? audio.buses.muffled : audio.buses.effects); };
  return [
    bus.on('actionStart', (e) => play(near, (pl, o) => {
      if (e.kind === 'search') {
        // Doors and drawers, and things pushed about inside.
        audio.burst('bandpass', 1300 * jitter(0.3), 1.2, 0.18, 0.12, o, 0);
        for (let i = 0; i < 5; i++) audio.burst('bandpass', 2200 * jitter(0.5), 2, 0.06, 0.07, o, (Math.random() - 0.5) * 0.4, 0.2 + i * 0.22 * jitter(0.4));
      } else if (e.kind === 'openTin') {
        for (let i = 0; i < 6; i++) audio.burst('bandpass', 3200 * jitter(0.2), 6, 0.05, 0.08, o, 0, i * 0.35);
      } else if (e.kind === 'equip' || e.kind === 'unequip') {
        audio.burst('bandpass', 900, 0.8, 0.25, 0.08, o, 0);
      }
    })),
    bus.on('itemMoved', () => play(near, (pl, o) => audio.burst('lowpass', 500 * jitter(0.3), 1, 0.05, 0.12, o, 0))),
    bus.on('tinOpened', () => play(near, (pl, o) => audio.tone('triangle', 1400, 900, 0.08, 0.06, o))),
    bus.on('ate', () => play(near, (pl, o) => { for (let i = 0; i < 3; i++) audio.burst('bandpass', 1800 * jitter(0.4), 2, 0.05, 0.07, o, 0, i * 0.16); })),
    bus.on('drank', () => play(near, (pl, o) => { for (let i = 0; i < 2; i++) audio.tone('sine', 380 * jitter(0.1), 240, 0.12, 0.08, o, i * 0.28); })),
    bus.on('torchToggled', () => play(near, (pl, o) => audio.burst('bandpass', 2500, 3, 0.025, 0.12, o, 0))),
    bus.on('lureLanded', (e) => play(locate(e.x, e.y), (pl, o) => {
      if (e.kind === 'bottle') {
        audio.burst('highpass', 3200, 0.7, 0.14, 0.7 * pl.gain, o, pl.pan);
        for (let i = 0; i < 7; i++) audio.burst('bandpass', 4500 + Math.random() * 3500, 8, 0.04, 0.2 * pl.gain, o, pl.pan, 0.04 + i * 0.04 + Math.random() * 0.03);
      } else {
        for (let i = 0; i < 4; i++) audio.tone('triangle', 900 * jitter(0.3), 600, 0.08, 0.18 * pl.gain * (1 - i * 0.2), o, i * 0.11 * jitter(0.3), pl.pan);
      }
    })),
    bus.on('throwStart', () => play(near, (pl, o) => audio.burst('bandpass', 600, 0.7, 0.2, 0.08, o, 0, 0.3))),
  ];
}
