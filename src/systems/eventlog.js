/**
 * The story of a run, kept for the death screen ("What happened", with clock times), built from
 * bus events. Some lines also go to the on-screen message log. Repeats are rate-limited so a long
 * fight does not fill the record with one line.
 */
import { placeName } from './places.js';
import { formatClock } from '../core/time.js';

const NUMBERS = ['None', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];

/**
 * A count in words, capitalised ("Three").
 * @param {number} n
 * @returns {string}
 */
export function countWord(n) {
  return NUMBERS[n] || String(n);
}

/**
 * Add a line to the record (and optionally to the on-screen log).
 * @param {any} sim
 * @param {string} text
 * @param {boolean} [show] also show it as a message
 * @param {string} [key] rate-limit key: the same key is recorded at most once per `every` seconds
 * @param {number} [every]
 * @returns {void}
 */
export function record(sim, text, show = false, key = '', every = 0) {
  if (key) {
    sim.logGate = sim.logGate || {};
    if (sim.time - (sim.logGate[key] ?? -1e9) < every) return;
    sim.logGate[key] = sim.time;
  }
  sim.log.push({ minutes: sim.clock.minutes, clock: formatClock(sim.clock), text });
  if (sim.log.length > 40) sim.log.shift();
  if (show) sim.bus.emit('message', { text, tone: 'info' });
}

/**
 * Subscribe the record to the simulation's events.
 * @param {any} sim
 * @returns {void}
 */
export function attachEventLog(sim) {
  const T = sim.data.files.text, M = T.messages, L = T.logLines;
  const p = sim.player;
  const where = () => placeName(sim, p.x, p.y);
  sim.bus.on('zombieChase', () => record(sim, M.seen, true, 'seen', 8));
  sim.bus.on('zombieHeard', (e) => {
    const line = (L.heard[e.kind] || L.heard.other).replace('{place}', where());
    record(sim, line, false, 'heard', 12);
  });
  sim.bus.on('playerHit', (e) => { if (!e.god) record(sim, L.hit.replace('{place}', where()), false, 'hit', 6); });
  sim.bus.on('winded', () => record(sim, L.winded, false, 'winded', 10));
  sim.bus.on('grabbed', (e) => record(sim, L.grabbed.replace('{count}', countWord(e.count)), true, 'grabbed', 6));
  sim.bus.on('pulledDown', () => record(sim, L.pulledDown, true));
  sim.bus.on('playerUp', () => record(sim, L.gotUp, false));
  sim.bus.on('zombieKilled', (e) => record(sim, L.kill.replace('{place}', placeName(sim, e.x, e.y)), false));
  sim.bus.on('weaponBroke', (e) => record(sim, M.weaponBroke.replace('{item}', e.name.toLowerCase()), true));
  sim.bus.on('barrierBroken', (e) => record(sim, M.barrierBroken.replace('{name}', e.kind === 'window' ? 'window' : String(e.name).toLowerCase()), true));
  sim.bus.on('itemPicked', (e) => record(sim, M.pickedUp.replace('{item}', e.name.toLowerCase()), true));
  sim.bus.on('itemDropped', (e) => sim.bus.emit('message', { text: M.dropped.replace('{item}', e.name.toLowerCase()), tone: 'info' }));
  sim.bus.on('shout', () => record(sim, L.shout.replace('{place}', where()), true, 'shout', 3));
  sim.bus.on('playerDied', () => record(sim, L.died, false));
}
