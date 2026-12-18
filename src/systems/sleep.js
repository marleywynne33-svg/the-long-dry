/**
 * Sleep (MILESTONE4.md). Right-click a bed or couch and choose Sleep: it needs tiredness of 25 or
 * more, no zombie in view, pain under 70 and stress under 90, and says why if not. Asleep, time
 * runs at 20x and zombies keep acting; tiredness falls 12 an hour in a bed, 9 on a couch and 6 on
 * the floor (where you drop if tiredness reaches 100), and thirst and hunger rise at half rate.
 * You wake rested, when hurt or getting worse (bleeding, illness), when a noise louder than a walk
 * reaches you, when a need reaches its worst, or with Esc (and you cannot lie down with one there); waking always drops the game to 1x and the log says why.
 */
import { setSpeed } from '../core/time.js';
import { waterInReach } from './water.js';
import { muffledRadius } from './noise.js';
import { cancelActions } from './actions.js';

/**
 * Find the beds and couches, and listen for what wakes you.
 * @param {any} sim
 * @returns {void}
 */
export function initSleep(sim) {
  const S = sim.data.files.sleep, F = sim.data.files.furniture.types, p = sim.player;
  /** @type {Map<string, any>} */
  const all = new Map();
  for (const f of sim.world.furniture) {
    const where = S.beds.includes(f.type) ? 'bed' : S.couches.includes(f.type) ? 'couch' : null;
    if (where) all.set('b:' + f.id, { id: 'b:' + f.id, where, name: F[f.type].name, box: f.collide.slice(), furn: f.id });
  }
  sim.beds = all;
  p.sleep = null;
  sim.bus.on('playerHit', (e) => { if (p.sleep && !e.god) wake(sim, 'hurt'); });
  sim.bus.on('noise', (e) => {
    if (!p.sleep || e.radius <= S.wakeNoise) return;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d > e.radius) return;
    // Walls muffle it: it wakes you only if it still carries to where you lie.
    if (d <= muffledRadius(sim.world, e.x, e.y, p.x, p.y, e.radius, sim.data.files.noise.wallFactor, e.z ?? p.z, p.z)) wake(sim, 'noise', e.kind);
  });
  // Getting worse in your sleep (bleeding, illness, a need) wakes you: Healthy to Hurt, and so on.
  sim.bus.on('conditionChanged', (e) => { if (p.sleep && !p.dead && e.index > e.was) wake(sim, 'weak'); });
  sim.bus.on('needStage', (e) => {
    if (p.sleep && e.stage > e.was && e.stage >= sim.data.files.needs.stages.length && e.need !== 'tiredness') wake(sim, 'need', e.need);
  });
}

/**
 * A bed or couch by id, or null.
 * @param {any} sim
 * @param {string} id
 * @returns {any|null}
 */
export function bedById(sim, id) {
  return (sim.beds && sim.beds.get(id)) || null;
}

/**
 * Is any zombie in view (not dead)?
 * @param {any} sim
 * @returns {boolean}
 */
export function zombieInView(sim) {
  return sim.zombies.some((z) => z.seenByPlayer && z.state !== 'dead');
}

/**
 * Why you cannot lie down here now (a key into text.sleep.why), or null if you can.
 * @param {any} sim
 * @param {string} id a bed or couch
 * @returns {string|null}
 */
export function sleepBlocked(sim, id) {
  const p = sim.player, S = sim.data.files.sleep, b = bedById(sim, id);
  if (p.dead || p.down) return 'cannot';
  if (p.sleep) return 'asleep';
  if (!b) return 'gone';
  // Fumes from a generator running in the building you are in (Milestone 6): the air is bad, and you will not drift off in it.
  if (sim.util && sim.util.fumes >= sim.data.files.utilities.generator.fumeWarnMinutes) return 'fumes';
  if (!waterInReach(sim, b)) return 'outOfReach';
  if (p.needs.tiredness < S.minTiredness) return 'notTired';
  if (zombieInView(sim)) return 'zombieInView';
  if (p.needs.pain >= S.maxPain) return 'pain';
  if (p.needs.stress >= S.maxStress) return 'stress';
  // A need already at its worst (the game drops to 1x for it): see to it before sleeping at 20x.
  const last = sim.data.files.needs.stages.length;
  for (const id of ['thirst', 'hunger', 'heat', 'sickness', 'boredom']) if (p.needStage[id] >= last) return 'need_' + id;
  return null;
}

/**
 * Lie down and sleep. where is 'bed', 'couch' or 'floor' (collapsing: no checks).
 * @param {any} sim
 * @param {string|null} id the bed or couch, or null for the floor
 * @returns {{ok:boolean, why?:string}}
 */
export function startSleep(sim, id) {
  const p = sim.player;
  if (id) {
    const why = sleepBlocked(sim, id);
    if (why) return { ok: false, why };
  } else if (p.dead || p.sleep) return { ok: false, why: 'cannot' };
  const b = id ? bedById(sim, id) : null;
  cancelActions(sim, 'sleep');
  p.sleep = { where: b ? b.where : 'floor', id: id || null, since: sim.time, from: p.needs.tiredness, x: p.x, y: p.y };
  if (b) { p.sleep.x = (b.box[0] + b.box[2]) / 2; p.sleep.y = (b.box[1] + b.box[3]) / 2; }
  p.moving = false;
  setSpeed(sim.clock, sim.data.files.sleep.speedIndex, sim.data.files.time);
  const quiet = !sim.zombies.some((z) => z.state !== 'dead' && Math.hypot(z.x - p.x, z.y - p.y) < sim.data.files.sleep.quietWithin);
  sim.bus.emit('fellAsleep', { where: p.sleep.where, name: b ? b.name : '', quiet });
  return { ok: true };
}

/**
 * Wake up: back to 1x, and the log says why.
 * @param {any} sim
 * @param {'rested'|'hurt'|'weak'|'noise'|'need'|'esc'} reason
 * @param {string} [detail] the need, or the kind of noise
 * @returns {boolean} true if you were asleep
 */
export function wake(sim, reason, detail = '') {
  const p = sim.player;
  if (!p.sleep) return false;
  const hours = (sim.time - p.sleep.since) / 60;
  p.sleep = null;
  setSpeed(sim.clock, 1, sim.data.files.time);
  // Eyes open: whatever is in view now is noticed afresh (and warned about).
  for (const z of sim.zombies) z.seenByPlayer = false;
  sim.bus.emit('woke', { reason, detail, hours });
  return true;
}

/**
 * Each step: drop asleep where you stand at tiredness 100; wake when rested.
 * @param {any} sim
 * @returns {void}
 */
export function stepSleep(sim) {
  const p = sim.player;
  // Dying asleep leaves you lying where you slept (player.sleep is kept for the body).
  if (p.dead) return;
  if (!p.sleep) {
    if (p.mods && p.mods.collapse && !p.down) { startSleep(sim, null); sim.bus.emit('collapsed', {}); }
    return;
  }
  if (p.needs.tiredness <= sim.data.files.sleep.wakeAt) wake(sim, 'rested');
}

/**
 * How far through the sleep you are, 0 to 1 (tiredness from where it started down to rested).
 * @param {any} sim
 * @returns {number}
 */
export function sleepProgress(sim) {
  const s = sim.player.sleep, W = sim.data.files.sleep.wakeAt;
  if (!s) return 0;
  return Math.max(0, Math.min(1, (s.from - sim.player.needs.tiredness) / Math.max(1e-6, s.from - W)));
}
