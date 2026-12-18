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
 * @param {string[]} [tags] the causes of death it bears on (untagged lines are about zombies; '*' all)
 * @returns {void}
 */
export function record(sim, text, show = false, key = '', every = 0, tags = undefined) {
  if (key) {
    sim.logGate = sim.logGate || {};
    if (sim.time - (sim.logGate[key] ?? -1e9) < every) return;
    sim.logGate[key] = sim.time;
  }
  sim.log.push(tags ? { minutes: sim.clock.minutes, clock: formatClock(sim.clock), text, tags } : { minutes: sim.clock.minutes, clock: formatClock(sim.clock), text });
  if (sim.log.length > 80) sim.log.shift();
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
  sim.bus.on('playerDied', () => record(sim, L.died, false, '', 0, ['*']));
}

/** Does a record line bear on this cause of death? */
function bearsOn(line, cause) {
  if (!line.tags) return cause === 'zombies';
  return line.tags.includes('*') || line.tags.includes(cause);
}

/**
 * What the death screen shows: the cause in one plain sentence (and, now it no longer matters, any
 * illness you had), time survived, distance walked, zombies put down, hits taken, and the last five
 * things that led there with their clock times.
 * @param {any} sim
 * @returns {{cause:string, note:string, survived:string, distance:string, kills:number, hits:number, days:number, planks:number, built:number, events:{clock:string, text:string}[]}}
 */
export function deathSummary(sim) {
  const p = sim.player, d = sim.death || { minutes: sim.clock.minutes, x: p.x, y: p.y, down: false };
  const C = sim.data.files.text.death;
  const why = d.cause || 'zombies';
  let near = d.attackers;
  if (near === undefined) { near = 0; for (const z of sim.zombies) if (z.state !== 'dead' && Math.hypot(z.x - d.x, z.y - d.y) <= 1.6) near++; }
  const where = placeName(sim, d.x, d.y);
  const many = countWord(Math.max(1, near)).toLowerCase();
  let cause;
  if (why !== 'zombies' && C.causes[why]) cause = C.causes[why];
  else if (d.down) cause = C.dragged.replace('{count}', many);
  else if (near >= 2) cause = C.many.replace('{count}', many);
  else if (near === 1) cause = C.one;
  else cause = C.unknown;
  cause = cause.replace('{place}', where);
  // The game never names an illness while you live; afterwards it may.
  const ill = (d.illness || []).filter((k) => !(k === 'zombie' && why === 'turning') && !(k === 'bacterial' && why === 'infection') && !(k === 'stomach' && why === 'sickness'));
  const note = ill.map((k) => C.illnessNotes[k] || '').filter(Boolean).join(' ');
  const mins = Math.max(0, Math.round(d.minutes - sim.stats.startMinutes));
  const survived = C.survived.replace('{days}', String(Math.floor(mins / 1440))).replace('{hours}', String(Math.floor((mins % 1440) / 60))).replace('{minutes}', String(mins % 60));
  const m = p.distance;
  const distance = m >= 1000 ? (m / 1000).toFixed(1) + ' km' : Math.round(m) + ' m';
  let lines = sim.log.filter((l) => bearsOn(l, why));
  if (lines.length < 2) lines = sim.log;
  // Milestone 6: how it went for the house: whole days lasted, planks and sheets put up, things built.
  const days = Math.floor(mins / 1440), planks = sim.stats.planksUp || 0, built = sim.stats.built || 0;
  return { cause, note, survived, distance, kills: sim.stats.kills, hits: sim.stats.hitsTaken, days, planks, built, events: lines.slice(-5).map((l) => ({ clock: l.clock, text: l.text })) };
}
