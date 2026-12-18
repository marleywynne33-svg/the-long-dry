/**
 * Sounds of the body (Milestone 4), synthesised like the rest: a wince when a wound lands, cloth
 * tearing into rags, the rustle of a bandage going on, the sting of antiseptic, the rattle of pills,
 * water running at a tap, a cough now and then while you are ill, and snoring while you sleep.
 * Random variation is sound only, so Math.random is allowed here (src/audio).
 */

const jitter = (a) => 1 + (Math.random() - 0.5) * a;

/**
 * Subscribe the body sounds to the simulation's event bus.
 * @param {any} audio AudioSystem
 * @param {any} bus
 * @returns {(() => void)[]} unsubscribers
 */
export function attachBodySounds(audio, bus) {
  const fx = () => audio.buses.effects;
  const ok = () => !!audio.ctx;
  return [
    bus.on('wounded', (e) => { if (ok()) wince(audio, fx(), e.type === 'bite' || e.type === 'fracture' ? 1.4 : 1); }),
    bus.on('actionStart', (e) => {
      if (!ok()) return;
      const o = fx();
      if (e.kind === 'tear') {
        // A long rip, then a shorter one.
        for (let i = 0; i < 2; i++) for (let j = 0; j < 9; j++) audio.burst('bandpass', 2600 * jitter(0.5), 1.5, 0.05, 0.12, o, 0, i * 1.2 + j * 0.06);
      } else if (e.kind === 'treat') {
        // Bandaging: soft passes of cloth round and round.
        for (let i = 0; i < 6; i++) audio.burst('bandpass', 700 * jitter(0.3), 0.7, 0.35, 0.06, o, (i % 2 ? 0.15 : -0.15), i * 0.6);
      } else if (e.kind === 'drinkWater' || e.kind === 'fillBottle' || e.kind === 'splash') {
        audio.burst('highpass', 1800, 0.5, Math.min(2.5, e.dur * 0.8), 0.05, o, 0);
      }
    }),
    bus.on('treated', (e) => {
      if (!ok()) return;
      const o = fx();
      if (e.how === 'painkillers' || e.how === 'antibiotics') for (let i = 0; i < 4; i++) audio.burst('bandpass', 3800 * jitter(0.3), 5, 0.03, 0.08, o, 0, i * 0.07);
      else if (e.how === 'disinfect' || e.how === 'stitch') wince(audio, o, 0.6);
    }),
    // A new skill level: two soft notes, nothing more. A finished handbook: pages turning.
    bus.on('skillUp', () => { if (!ok()) return; audio.tone('sine', 523, 523, 0.22, 0.035, fx()); audio.tone('sine', 784, 784, 0.34, 0.03, fx(), 0.14); }),
    bus.on('bookRead', () => { if (!ok()) return; for (let i = 0; i < 4; i++) audio.burst('bandpass', 2200 * jitter(0.3), 1.2, 0.06, 0.05, fx(), 0, i * 0.18); }),
    bus.on('woke', (e) => { if (ok() && e.reason !== 'rested' && e.reason !== 'esc') audio.tone('sawtooth', 190, 240, 0.2, 0.05, fx()); }),
  ];
}

/** A short sharp breath through the teeth, and a low "ngh". */
function wince(audio, o, k) {
  audio.burst('highpass', 3000, 0.6, 0.12, 0.07 * k, o, 0);
  audio.tone('sawtooth', 175 * jitter(0.1), 120, 0.16, 0.05 * k, o, 0.08);
}

/**
 * Every frame while playing: a cough now and then while ill, snoring while asleep.
 * @param {any} audio
 * @param {any} p the player
 * @param {number} dt real seconds
 * @param {boolean} playing
 * @returns {void}
 */
export function bodyLoop(audio, p, dt, playing) {
  if (!audio.ctx || !playing || p.dead || !p.needs) return;
  const st = audio._bodyLoop || (audio._bodyLoop = { cough: 4, snore: 1 });
  const o = audio.buses.effects;
  st.cough -= dt;
  if (p.needs.sickness >= 50 && st.cough <= 0) {
    st.cough = 7 + Math.random() * 8;
    const n = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      audio.burst('lowpass', 520 * jitter(0.2), 1.2, 0.16, 0.22, o, 0, i * 0.32);
      audio.burst('bandpass', 1400 * jitter(0.2), 1, 0.08, 0.06, o, 0, i * 0.32 + 0.02);
    }
  }
  st.snore -= dt;
  if (p.sleep && st.snore <= 0) {
    st.snore = 3.2 + Math.random() * 0.8;
    audio.burst('lowpass', 160, 3, 1.1, 0.1, o, 0);
    audio.tone('sawtooth', 70, 62, 1.0, 0.025, o);
  }
}
