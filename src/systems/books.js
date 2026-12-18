/**
 * Handbooks (Milestone 6, data/skills.json "books"). Reading takes 60 game minutes and can be stopped and picked up
 * again: the progress lives on that very copy of the book (item.read, 0 to 1) and is written as the minutes pass, so a
 * save in the middle of a chapter keeps it. It needs light and no zombie in view. Finishing it makes that skill's
 * experience count double until the level passes the book's range (sim.skills.boost).
 */
import { itemDef } from '../entities/items.js';
import { skillsOf } from './skills.js';
import { lightToReadBy } from './lightcheck.js';

/**
 * A book's skill range, or null if the item is not a handbook.
 * @param {any} sim
 * @param {any} it item instance
 * @returns {{skill:string, from:number, to:number}|null}
 */
export function bookOf(sim, it) {
  const d = itemDef(sim.data, it.id);
  return d.book || null;
}

/**
 * Is a zombie in view now?
 * @param {any} sim
 * @returns {boolean}
 */
export function zombieInView(sim) {
  for (const z of sim.zombies) if (z.seenByPlayer && z.state !== 'dead' && z.state !== 'down') return true;
  return false;
}

/**
 * Why this book cannot be read now (a key into text.inventory.why), or null.
 * @param {any} sim
 * @param {number} uid
 * @returns {string|null}
 */
export function readBlocked(sim, uid) {
  const p = sim.player, it = p.inv.find((i) => i.uid === uid);
  if (!it || !bookOf(sim, it)) return 'readGone';
  if ((it.read || 0) >= 1) return 'readDone';
  if (p.sleep) return 'readAsleep';
  if (zombieInView(sim)) return 'readSeen';
  if (!lightToReadBy(sim, sim.data.files.skills.reading.daylightAbove)) return 'readDark';
  return null;
}

/**
 * Game minutes of reading left in a copy.
 * @param {any} sim
 * @param {any} it
 * @returns {number}
 */
export function minutesLeft(sim, it) {
  return (1 - Math.min(1, it.read || 0)) * sim.data.files.skills.reading.minutes;
}

/**
 * Called each step while a read action runs: write the progress onto the book, and stop if the light goes or a zombie appears.
 * @param {any} sim
 * @param {any} a the action ({uid, read0, total, t})
 * @returns {string|null} why it must stop, or null
 */
export function trackReading(sim, a) {
  const it = sim.player.inv.find((i) => i.uid === a.uid);
  if (!it) return 'readGone';
  it.read = Math.min(1, a.read0 + a.t / a.total);
  if (a.t > 0.5) {
    const why = readBlocked(sim, a.uid);
    if (why && why !== 'readDone') return why;
  }
  return null;
}

/**
 * The last minute has been read.
 * @param {any} sim
 * @param {number} uid
 * @returns {{ok:boolean, why?:string}}
 */
export function finishReading(sim, uid) {
  const it = sim.player.inv.find((i) => i.uid === uid), b = it && bookOf(sim, it);
  if (!b) return { ok: false, why: 'readGone' };
  it.read = 1;
  const sk = skillsOf(sim);
  sk.boost[b.skill] = Math.max(sk.boost[b.skill] ?? 0, b.to);
  const T = sim.data.files.text.skills, cfg = sim.data.files.skills;
  sim.bus.emit('bookRead', { id: it.id, skill: b.skill });
  sim.bus.emit('message', { text: T.bookDone.replace('{name}', itemDef(sim.data, it.id).name).replace('{skill}', cfg.list.find((s) => s.id === b.skill).name).replace('{to}', String(b.to)), tone: 'info' });
  return { ok: true };
}
