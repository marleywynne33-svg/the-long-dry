/**
 * Passing the time (MILESTONE4.md): reading a newspaper or playing cards takes 20 seconds and
 * takes 30 off boredom, at most once an hour. Nothing is used up.
 */
import { addNeed } from './needs.js';

/**
 * Why this cannot be done now (a key into text.inventory.why), or null.
 * @param {any} sim
 * @param {number} uid
 * @returns {string|null}
 */
export function pastimeBlocked(sim, uid) {
  const p = sim.player, B = sim.data.files.needs.boredom;
  const it = p.inv.find((i) => i.uid === uid);
  if (!it) return 'gone';
  if (!sim.data.files.treatment.boredomActivity.items.includes(it.id)) return 'gone';
  if (sim.time - (p.pastimeAt ?? -1e9) < B.cooldownMinutes) return 'doneLately';
  return null;
}

/**
 * Read or play (the bar has filled).
 * @param {any} sim
 * @param {number} uid
 * @returns {{ok:boolean, why?:string}}
 */
export function passTime(sim, uid) {
  const why = pastimeBlocked(sim, uid);
  if (why) return { ok: false, why };
  const p = sim.player, it = p.inv.find((i) => i.uid === uid);
  addNeed(sim, 'boredom', -sim.data.files.needs.boredom.reliefActivity);
  p.boredStress = Math.min(p.boredStress || 0, p.needs.stress);
  p.pastimeAt = sim.time;
  sim.bus.emit('pastime', { id: it.id });
  return { ok: true };
}
