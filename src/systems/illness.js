/**
 * Illness (MILESTONE4.md). Food sickness comes from rotten food or bad water: over six hours hunger
 * rises by 20 and condition falls by 15. Whatever the illness, the player only ever sees the same
 * Sickness need (Queasy, Feverish, Very ill, Failing), never its name.
 */
import { addNeed } from './needs.js';
import { loseCondition } from './condition.js';

/**
 * Set up an empty record of illnesses.
 * @param {any} sim
 * @returns {void}
 */
export function initIllness(sim) {
  sim.player.illness = { stomach: null };
}

/**
 * Catch food sickness (or have it start over if already sick).
 * @param {any} sim
 * @param {'food'|'water'} source
 * @returns {void}
 */
export function catchStomachBug(sim, source) {
  const S = sim.data.files.illness.stomach, p = sim.player;
  const cur = p.illness.stomach;
  if (cur && cur.left > S.hours / 2) return;
  p.illness.stomach = { left: S.hours, source };
  sim.bus.emit('fellIll', { kind: 'stomach', source });
}

/**
 * Advance illnesses by a step and set the Sickness need from them.
 * @param {any} sim
 * @param {number} dt simulation seconds
 * @returns {void}
 */
export function stepIllness(sim, dt) {
  const p = sim.player, I = sim.data.files.illness;
  if (p.dead || !p.illness) return;
  const h = dt / 60;
  let sick = 0;
  const st = p.illness.stomach;
  if (st) {
    const S = I.stomach, part = Math.min(h, st.left);
    addNeed(sim, 'hunger', (S.hunger / S.hours) * part);
    loseCondition(sim, (S.condition / S.hours) * part, 'sickness');
    st.left -= h;
    if (st.left <= 1e-9) p.illness.stomach = null;
    else sick = Math.max(sick, S.sickness);
  }
  p.needs.sickness = sick;
}

/**
 * Is the player ill at all (for healing, which waits until you are well)?
 * @param {any} sim
 * @returns {boolean}
 */
export function isIll(sim) {
  return (sim.player.needs && sim.player.needs.sickness > 0) || false;
}
