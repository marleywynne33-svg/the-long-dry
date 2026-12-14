/**
 * Sounds of Milestone 2, made in code like the rest: zombie groans and alert cries, bashing,
 * doors giving way, breaking glass, swings that miss, a different impact for each weapon, the
 * player's grunts, heavy breathing when tired, a heartbeat at low health, and bodies falling.
 * Each is placed left or right by where it is on screen, quieter with distance, and muffled
 * (low-pass, quieter) by every wall or closed door between it and the player.
 * Random variation here is sound only, so Math.random is allowed (src/audio).
 */

/**
 * @typedef {Object} Place
 * @property {number} gain 0..1 by distance and walls (0: out of earshot)
 * @property {number} pan -1..1
 * @property {boolean} muffled
 */

const jitter = (a) => 1 + (Math.random() - 0.5) * a;

/**
 * Subscribe the fight sounds to a simulation's events.
 * @param {any} audio the AudioSystem
 * @param {any} bus the simulation's event bus
 * @param {(x: number, y: number) => Place} locate where a sound at (x, y) is, for the listener
 * @returns {(() => void)[]} unsubscribe functions
 */
export function attachFightSounds(audio, bus, locate) {
  const at = (e) => locate(e.x, e.y);
  const out = (pl) => (pl.muffled ? audio.buses.muffled : audio.buses.effects);
  const on = (name, fn) => bus.on(name, (e) => { if (!audio.ctx) return; const pl = at(e); if (pl.gain > 0.01) fn(e, pl, out(pl)); });
  return [
    on('zombieGroan', (e, pl, o) => {
      audio.tone('sawtooth', 105 * jitter(0.2), 72 * jitter(0.2), 0.9, 0.07 * pl.gain, o, 0, pl.pan);
      audio.burst('bandpass', 420 * jitter(0.3), 2.5, 0.8, 0.07 * pl.gain, o, pl.pan);
    }),
    on('zombieCry', (e, pl, o) => {
      audio.tone('sawtooth', 170, 360 * jitter(0.15), 0.22, 0.12 * pl.gain, o, 0, pl.pan);
      audio.tone('sawtooth', 360, 140, 0.45, 0.11 * pl.gain, o, 0.2, pl.pan);
      audio.burst('bandpass', 900, 1.5, 0.6, 0.08 * pl.gain, o, pl.pan);
    }),
    on('zombieBash', (e, pl, o) => {
      if (e.kind === 'window') { audio.burst('bandpass', 2400, 3, 0.05, 0.25 * pl.gain, o, pl.pan); audio.burst('lowpass', 300, 1, 0.08, 0.3 * pl.gain, o, pl.pan); return; }
      audio.burst('lowpass', 170 * jitter(0.2), 1, 0.16, 0.65 * pl.gain, o, pl.pan);
      audio.burst('bandpass', 950 * jitter(0.2), 2, 0.05, 0.2 * pl.gain, o, pl.pan, 0.01);
    }),
    on('barrierBroken', (e, pl, o) => {
      if (e.kind === 'window') { glass(audio, pl, o); return; }
      audio.burst('bandpass', 2000, 2, 0.08, 0.5 * pl.gain, o, pl.pan);
      audio.burst('highpass', 3200, 0.7, 0.3, 0.25 * pl.gain, o, pl.pan, 0.03);
      audio.burst('lowpass', 140, 1, 0.35, 0.8 * pl.gain, o, pl.pan, 0.06);
    }),
    on('swingMiss', (e, pl, o) => { audio.burst('bandpass', 1100 * jitter(0.2), 0.8, 0.17, 0.22 * pl.gain, o, pl.pan); }),
    on('hit', (e, pl, o) => impact(audio, e.impact, e.head, pl, o)),
    on('zombieStrike', (e, pl, o) => { audio.burst('bandpass', 700, 0.9, 0.12, 0.12 * pl.gain, o, pl.pan); }),
    on('playerHit', (e, pl, o) => {
      if (e.god) return;
      audio.burst('lowpass', 260, 1, 0.1, 0.5 * pl.gain, o, pl.pan);
      grunt(audio, pl, o, 1);
    }),
    on('attackStart', (e, pl, o) => { if (e.slow) grunt(audio, pl, o, 0.6); }),
    on('zombieKilled', (e, pl, o) => fall(audio, pl, o)),
    on('zombieDown', (e, pl, o) => fall(audio, pl, o)),
    on('pulledDown', (e, pl, o) => { fall(audio, pl, o); grunt(audio, pl, o, 1.2); }),
    on('playerDied', (e, pl, o) => fall(audio, pl, o)),
    on('shout', (e, pl, o) => { audio.tone('sawtooth', 210, 260, 0.35, 0.12, o, 0, pl.pan); audio.burst('bandpass', 800, 1.2, 0.35, 0.08, o, pl.pan); }),
  ];
}

function impact(audio, kind, head, pl, o) {
  const g = pl.gain;
  switch (kind) {
    case 'wood':
      audio.burst('bandpass', 750 * jitter(0.2), 3, 0.07, 0.55 * g, o, pl.pan);
      audio.tone('triangle', 190, 115, 0.13, 0.3 * g, o, 0, pl.pan);
      break;
    case 'picket':
      // Thinner, harder wood: a sharp crack with a short ring.
      audio.burst('bandpass', 1500 * jitter(0.2), 5, 0.05, 0.5 * g, o, pl.pan);
      audio.tone('triangle', 420, 260, 0.08, 0.22 * g, o, 0, pl.pan);
      break;
    case 'metal':
      // Steel on bone: a dull clang with a short ring.
      audio.burst('bandpass', 950 * jitter(0.15), 4, 0.06, 0.5 * g, o, pl.pan);
      audio.tone('triangle', 330 * jitter(0.1), 210, 0.22, 0.22 * g, o, 0, pl.pan);
      break;
    case 'blade':
      // A wet chop: a hiss with a thud under it.
      audio.burst('highpass', 2600 * jitter(0.2), 0.8, 0.07, 0.4 * g, o, pl.pan);
      audio.burst('lowpass', 220, 1, 0.09, 0.45 * g, o, pl.pan, 0.01);
      break;
    case 'fist': audio.burst('lowpass', 260, 1, 0.08, 0.55 * g, o, pl.pan); break;
    case 'stomp': audio.burst('lowpass', 120, 1, 0.16, 0.8 * g, o, pl.pan); audio.burst('bandpass', 600, 2, 0.05, 0.2 * g, o, pl.pan); break;
    case 'shove': audio.burst('bandpass', 500, 0.8, 0.1, 0.28 * g, o, pl.pan); break;
    default: audio.burst('lowpass', 300, 1, 0.08, 0.4 * g, o, pl.pan);
  }
  if (head) audio.burst('bandpass', 1600, 4, 0.05, 0.35 * g, o, pl.pan, 0.01);
}

function glass(audio, pl, o) {
  audio.burst('highpass', 3500, 0.7, 0.12, 0.6 * pl.gain, o, pl.pan);
  for (let i = 0; i < 6; i++) audio.burst('bandpass', 5000 + Math.random() * 3000, 8, 0.04, 0.18 * pl.gain, o, pl.pan, 0.05 + i * 0.045 + Math.random() * 0.03);
}

function fall(audio, pl, o) {
  audio.burst('lowpass', 140, 1, 0.26, 0.6 * pl.gain, o, pl.pan);
  audio.burst('bandpass', 320, 1, 0.12, 0.2 * pl.gain, o, pl.pan, 0.05);
}

function grunt(audio, pl, o, k) {
  audio.tone('sawtooth', 150 * jitter(0.15), 105, 0.14, 0.05 * k, o, 0, pl.pan);
}

/**
 * The player's own body: heavy breathing when short of breath, a heartbeat at low health or stressed.
 * Call every frame while playing.
 * @param {any} audio
 * @param {any} p the player
 * @param {any} c data/combat.json
 * @param {number} dt real seconds
 * @param {boolean} playing false while paused or on a menu
 * @returns {void}
 */
export function bodySounds(audio, p, c, dt, playing) {
  if (!audio.ctx || !playing || p.dead) return;
  const st = audio._body || (audio._body = { breath: 0, beat: 0 });
  const tired = p.winded || p.stamina < c.stamina.weakBelow;
  st.breath -= dt;
  if (tired && st.breath <= 0) {
    st.breath = p.winded ? 0.75 : 1.1;
    audio.burst('bandpass', 900, 0.6, 0.38, p.winded ? 0.1 : 0.06, audio.buses.effects);
  }
  // A heartbeat at low health, and when stressed (MILESTONE4.md, stress 50+).
  const low = p.health < c.health.lowAt || !!(p.mods && p.mods.heartbeat);
  st.beat -= dt;
  if (low && st.beat <= 0) {
    const k = Math.max(0, 1 - p.health / c.health.lowAt);
    st.beat = 0.95 - k * 0.35;
    audio.tone('sine', 62, 42, 0.12, 0.35, audio.buses.effects);
    audio.tone('sine', 58, 40, 0.1, 0.25, audio.buses.effects, 0.17);
  }
}
