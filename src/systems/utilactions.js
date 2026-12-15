/**
 * The timed jobs and commands of Milestone 6's utilities, kept out of actions.js and commands.js: feeding, lighting and boiling at a
 * campfire; starting, stopping, fuelling, connecting and packing up a generator; filling a fuel can at a servo pump; and the radio.
 */
import { queueAction } from './actions.js';
import { fireBlocked, useFire } from './fire.js';
import { genBlocked, useGenerator } from './generator.js';
import { pumpBlocked, pumpSeconds, pumpNoise, usePump } from './fuelpump.js';
import { toggleRadio } from './radio.js';
import { emitNoise } from './noise.js';
import { centreOf } from './fire.js';

const FIRE = new Set(['feedFire', 'lightFire', 'boil']);
const GEN = new Set(['genStart', 'genStop', 'genFuel', 'genConnect', 'genDisconnect']);

/**
 * Is this a kind of action handled here?
 * @param {string} kind
 * @returns {boolean}
 */
export function isUtilKind(kind) {
  return FIRE.has(kind) || GEN.has(kind) || kind === 'pump';
}

/**
 * How long a utility action takes, in seconds.
 * @param {any} sim
 * @param {any} a
 * @returns {number}
 */
export function utilSeconds(sim, a) {
  const U = sim.data.files.utilities, C = U.campfire, G = U.generator;
  switch (a.kind) {
    case 'feedFire': return C.feedSeconds;
    case 'lightFire': return C.lightSeconds;
    case 'boil': return C.boilSeconds;
    case 'genStart': case 'genStop': return G.startSeconds;
    case 'genFuel': return G.fillSeconds;
    case 'genConnect': return G.connectSeconds;
    case 'genDisconnect': return G.startSeconds;
    case 'pump': return pumpSeconds(sim, sim.world.furniture[a.fid]);
    default: return 1;
  }
}

/**
 * What a utility action does as it starts (a hand pump is noisy).
 * @param {any} sim
 * @param {any} a
 * @returns {void}
 */
export function utilStart(sim, a) {
  if (a.kind === 'pump') { const f = sim.world.furniture[a.fid]; if (f) pumpNoise(sim, f); }
  if (a.kind === 'genStart') { const f = sim.world.furniture[a.fid]; if (f) { const c = centreOf(f); emitNoise(sim, c.x, c.y, sim.data.files.utilities.generator.noise * 0.5, 'generator'); } }
}

/**
 * Do what a finished utility action does.
 * @param {any} sim
 * @param {any} a
 * @returns {{ok:boolean, why?:string}}
 */
export function utilFinish(sim, a) {
  if (FIRE.has(a.kind)) return useFire(sim, a.fid, a.kind);
  if (GEN.has(a.kind)) return useGenerator(sim, a.fid, a.kind, a.b);
  if (a.kind === 'pump') return usePump(sim, a.fid);
  return { ok: false, why: 'gone' };
}

/** The reason a command could not be queued, or null. */
function blocked(sim, c) {
  const f = sim.world.furniture[c.fid];
  if (FIRE.has(c.do)) return fireBlocked(sim, f, c.do);
  if (GEN.has(c.do)) return genBlocked(sim, f, c.do, c.b);
  return pumpBlocked(sim, f);
}

/**
 * Handle a command from the menus. Returns true if it was one of ours.
 * @param {any} sim
 * @param {any} c {do, fid?, b?, uid?}
 * @param {(sim:any, key:string) => string} why words for a reason key
 * @returns {boolean}
 */
export function utilCommand(sim, c, why) {
  const say = (text) => sim.bus.emit('message', { text, tone: 'warn' });
  if (c.do === 'radio') { const r = toggleRadio(sim, c.uid); if (!r.ok) say(why(sim, r.why)); return true; }
  if (c.do === 'placeGenerator') {
    if (!sim.player.inv.some((i) => i.id === 'generator')) say(why(sim, 'genNoItem'));
    else sim.bus.emit('startPlacing', { sid: 'generator' });
    return true;
  }
  if (!isUtilKind(c.do)) return false;
  const w = blocked(sim, c);
  if (w) say(why(sim, w));
  else queueAction(sim, { kind: c.do, fid: c.fid, b: c.b });
  return true;
}
