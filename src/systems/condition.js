/**
 * Condition and blood (MILESTONE4.md): two hidden values, 0 to 100, that replace the Milestone 2
 * health bar. Either reaching 0 kills you. They show only as words (Healthy, Hurt, Badly hurt,
 * Critical) from whichever is lower; player.health keeps that lower value so older code (the low
 * health warning and screen edge) still reads one number. Every loss names its cause, so the death
 * screen can say what killed you.
 */
import { killPlayer } from './health.js';

/**
 * Start healthy.
 * @param {any} sim
 * @returns {void}
 */
export function initCondition(sim) {
  const p = sim.player;
  p.condition = 100;
  p.blood = 100;
  p.health = 100;
  p.condIndex = 0;
  /** What has been wearing you down, most recent last: [{cause, at}] (for the death screen). */
  p.harm = [];
}

/** Keep player.health (the lower of the two) up to date, and announce a change of word. */
function sync(sim) {
  const p = sim.player;
  p.health = Math.min(p.condition, p.blood);
  const w = conditionWord(sim);
  if (p.condIndex !== undefined && w.index !== p.condIndex) sim.bus.emit('conditionChanged', { index: w.index, was: p.condIndex, word: w.word });
  p.condIndex = w.index;
}

/** Note what is doing the harm (merged with the last note if it is the same cause). */
function note(sim, cause) {
  const h = sim.player.harm, last = h[h.length - 1];
  if (last && last.cause === cause) { last.at = sim.time; return; }
  h.push({ cause, at: sim.time });
  if (h.length > 20) h.shift();
}

/**
 * Lose condition. At 0 you die of the cause.
 * @param {any} sim
 * @param {number} amount
 * @param {string} cause thirst | hunger | heat | blood | infection | turning | zombies | sickness | fall
 * @param {any} [by] a zombie, if one did it
 * @returns {void}
 */
export function loseCondition(sim, amount, cause, by) {
  const p = sim.player;
  if (p.dead || amount <= 0) return;
  p.condition = Math.max(0, p.condition - amount);
  note(sim, cause);
  sync(sim);
  if (p.condition <= 0) die(sim, cause, by);
}

/**
 * Lose blood (bleeding). At 0 you die of blood loss.
 * @param {any} sim
 * @param {number} amount
 * @returns {void}
 */
export function loseBlood(sim, amount) {
  const p = sim.player;
  if (p.dead || amount <= 0) return;
  p.blood = Math.max(0, p.blood - amount);
  note(sim, 'blood');
  sync(sim);
  if (p.blood <= 0) die(sim, 'blood', null);
}

/** Death from any cause: the cause (and any illness) goes on the record for the death screen. */
function die(sim, cause, by) {
  killPlayer(sim, by || null);
  if (!sim.death) return;
  sim.death.cause = cause;
  const I = sim.player.illness || {};
  sim.death.illness = Object.keys(I).filter((k) => I[k]);
}

/**
 * Get some back (healing): condition and blood, each capped at 100.
 * @param {any} sim
 * @param {number} condition
 * @param {number} blood
 * @returns {void}
 */
export function recover(sim, condition, blood) {
  const p = sim.player;
  if (p.dead) return;
  p.condition = Math.min(100, p.condition + Math.max(0, condition));
  p.blood = Math.min(100, p.blood + Math.max(0, blood));
  sync(sim);
}

/**
 * Heal a step's worth (MILESTONE4.md): blood comes back 2 an hour while nothing bleeds; condition
 * 1 an hour awake or 3 asleep, but only when hunger and thirst are under 50 and you are neither
 * bleeding nor sick (and not too hungry to heal at all).
 * @param {any} sim
 * @param {number} dt simulation seconds
 * @param {boolean} bleeding
 * @param {boolean} ill
 * @returns {void}
 */
export function stepRecovery(sim, dt, bleeding, ill) {
  const p = sim.player, H = sim.data.files.body.heal, n = p.needs;
  if (p.dead || !n) return;
  const h = dt / 60;
  if (bleeding) return;
  const fed = n.hunger < H.healNeedsBelow && n.thirst < H.healNeedsBelow && !(p.mods && p.mods.noHealing);
  recover(sim, fed && !ill ? (p.sleep ? H.conditionAsleep : H.conditionAwake) * h : 0, H.blood * h);
}

/**
 * Set condition directly (scenarios and the debug panel).
 * @param {any} sim
 * @param {number} condition
 * @param {number} [blood]
 * @returns {void}
 */
export function setCondition(sim, condition, blood) {
  const p = sim.player;
  p.condition = Math.max(0, Math.min(100, condition));
  if (blood !== undefined) p.blood = Math.max(0, Math.min(100, blood));
  sync(sim);
}

/**
 * The word for how you are: Healthy, Hurt, Badly hurt or Critical, from the lower of the two.
 * @param {any} sim
 * @returns {{index:number, word:string}} index 0 Healthy .. 3 Critical
 */
export function conditionWord(sim) {
  const B = sim.data.files.body.condition, v = Math.min(sim.player.condition, sim.player.blood);
  let i = 0;
  while (i < B.from.length - 1 && v < B.from[i]) i++;
  return { index: i, word: B.words[i] };
}
