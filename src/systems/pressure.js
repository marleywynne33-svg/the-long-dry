/**
 * Pressure (Milestone 6, section G, data/pressure.json). A house you have secured still gets tested: at night a window that shows light
 * or a campfire draws the zombies that can see it; each night from the second a few that already exist wander past; and a barricade
 * being hit or a tripwire rattling wakes you and says which way. Nothing here makes a zombie: it only sends the ones that are there.
 */
import { dayNumber, hourOfDay, daylight, dropToNormalSpeed } from '../core/time.js';
import { hashFloat } from '../core/random.js';
import { roomAtPoint } from '../world/world.js';
import { findFreeSpot } from '../world/collision.js';
import { lineOfSight } from '../ai/senses.js';
import { investigate } from '../ai/brain.js';
import { wake as wakeZombie } from '../ai/lod.js';
import { campfires, centreOf } from './fire.js';
import { blocksSight } from './barricade.js';
import { compassWord } from './vision.js';
import { wake } from './sleep.js';
import { record } from './eventlog.js';

const CALM = new Set(['idle', 'wander']);

/**
 * Make the record of tonight's visits (none yet).
 * @param {any} sim
 * @returns {void}
 */
export function initPressure(sim) {
  sim.pressure = { t: 0, night: 0, visits: [] };
}

/**
 * Listen for what wakes you: a barricade or built wall being bashed, a tripwire rattling.
 * @param {any} sim
 * @returns {void}
 */
export function attachPressure(sim) {
  const A = sim.data.files.pressure.alerts, T = sim.data.files.text.pressure;
  const alert = (x, y, line) => {
    const p = sim.player;
    if (p.dead || Math.hypot(x - p.x, y - p.y) > A.hearMetres) return;
    record(sim, line.replace('{dir}', compassWord(x - p.x, y - p.y)), true, 'alert', A.everySeconds);
    wake(sim, 'alert');
    dropToNormalSpeed(sim.clock);
  };
  sim.bus.on('zombieBash', (e) => { if (e.bar || e.built) alert(e.x, e.y, e.bar ? T.alertBash : T.alertBashSoft); });
  sim.bus.on('tripwire', (e) => alert(e.x, e.y, T.alertWire));
}

/**
 * Which night is it (the number of the evening it began on), or 0 in daylight?
 * @param {any} sim
 * @returns {number}
 */
export function nightOf(sim) {
  const V = sim.data.files.pressure.visitors, h = hourOfDay(sim.clock), day = dayNumber(sim.clock);
  return h >= V.nightFrom ? day : h < V.nightTo ? day - 1 : 0;
}

/** Every window that is showing light, with the spot just outside it. Built once and then looked at each time. */
function lightWindows(sim) {
  const w = sim.world;
  if (!w.windowLights) {
    w.windowLights = w.windows.map((win) => {
      const n = win.side === 'N';
      const a = roomAtPoint(w, win.x + (n ? 0.5 : -0.5), win.y + (n ? -0.5 : 0.5)), b = roomAtPoint(w, win.x + 0.5, win.y + 0.5);
      return { win, rooms: [a, b], n };
    });
  }
  return w.windowLights;
}

/** The lit sources near the player: windows and fires, each with where a watcher would look from. */
function litSources(sim) {
  const w = sim.world, P = sim.data.files.pressure.light, p = sim.player, out = [];
  for (const l of lightWindows(sim)) {
    const win = l.win;
    if (Math.abs(win.x - p.x) > P.reachMetres || Math.abs(win.y - p.y) > P.reachMetres) continue;
    const lit = l.rooms.map((ri) => ri >= 0 && w.rooms[ri].lit && !w.rooms[ri].outdoor && w.buildings[w.rooms[ri].building].power);
    if (!lit[0] && !lit[1]) continue;
    // Nothing can see through a tarp, sheet metal or a second plank, and so no light gets out either.
    if (blocksSight(sim.data.files.barricades, win)) continue;
    // The light goes out the side that is not the lit room.
    const sign = lit[0] ? 1 : -1, cx = win.x + (l.n ? 0.5 : 0), cy = win.y + (l.n ? 0 : 0.5);
    out.push({ x: cx + (l.n ? 0 : sign * P.window), y: cy + (l.n ? sign * P.window : 0), key: 'w' + win.index });
  }
  for (const { f } of campfires(sim)) if (f.fire.lit) { const c = centreOf(f); out.push({ x: c.x, y: c.y, key: 'f' + f.id }); }
  return out;
}

/** Zombies near a light that can see it come to look. */
function drawToLight(sim) {
  const P = sim.data.files.pressure.light, w = sim.world;
  if (daylight(hourOfDay(sim.clock), sim.data.files.time) >= P.nightBelow) return;
  const srcs = litSources(sim);
  if (!srcs.length) return;
  for (const z of sim.zombies) {
    if (z.dormant || !CALM.has(z.state)) continue;
    for (const s of srcs) {
      const d = Math.hypot(z.x - s.x, z.y - s.y);
      if (d > P.radius || d < 1.2 || !lineOfSight(w, z.x, z.y, s.x, s.y, z.z)) continue;
      investigate(sim, z, s.x, s.y, 'light');
      break;
    }
  }
}

/** Schedule tonight's visitors the first time the night is looked at, and send each one at its time. */
function sendVisitors(sim) {
  const V = sim.data.files.pressure.visitors, pr = sim.pressure, night = nightOf(sim);
  if (!night) return;
  if (pr.night !== night) {
    pr.night = night; pr.visits = [];
    if (night < V.firstNight) return;
    const n = V.perNight[0] + Math.floor(hashFloat(night, 401, sim.seed) * (V.perNight[1] - V.perNight[0] + 1));
    const start = (night - 1) * 1440 + V.nightFrom * 60;
    for (let i = 0; i < n; i++) pr.visits.push({ at: Math.round(start + hashFloat(night, 402 + i, sim.seed) * V.spreadHours * 60), done: false, i });
  }
  const m = sim.clock.minutes, p = sim.player;
  for (const v of pr.visits) {
    if (v.done || m < v.at) continue;
    v.done = true;
    // Zombies that are about, not busy, between a little way off and V.within metres; the one the seed picks goes.
    // The ones beyond the simulated ground (dormant) count too: the one picked is woken.
    const pool = sim.zombies.filter((z) => z.state !== 'dead' && (z.dormant || CALM.has(z.state)) && Math.hypot(z.x - p.x, z.y - p.y) <= V.within && Math.hypot(z.x - p.x, z.y - p.y) > V.farEnough);
    if (!pool.length) continue;
    pool.sort((a, b) => hashFloat(a.id, night * 7 + v.i, sim.seed) - hashFloat(b.id, night * 7 + v.i, sim.seed));
    const z = pool[0], ang = hashFloat(night, 420 + v.i, sim.seed) * Math.PI * 2, r = V.pass[0] + hashFloat(night, 430 + v.i, sim.seed) * (V.pass[1] - V.pass[0]);
    const spot = findFreeSpot(sim.world, p.x + Math.cos(ang) * r, p.y + Math.sin(ang) * r, z.r, z.z, 4);
    if (!spot) continue;
    if (z.dormant) wakeZombie(sim, z);
    // On its way: it is not put back to sleep for being far from you until it has had time to arrive.
    z.visitUntil = sim.time + V.stayAwakeMinutes;
    z.visitGoal = { x: spot.x, y: spot.y };
    legOf(sim, z);
    sim.bus.emit('visitorSent', { id: z.id, x: spot.x, y: spot.y });
  }
}

/**
 * Send a visitor on its next leg: a zombie cannot plan a route much beyond 40 m, so one from further off is sent to a spot at most `leg` metres
 * along the way, and on to the next when it gets there, until it is near the place it was meant to pass.
 */
function legOf(sim, z) {
  const V = sim.data.files.pressure.visitors, g = z.visitGoal, d = Math.hypot(g.x - z.x, g.y - z.y);
  if (d <= V.leg) { investigate(sim, z, g.x, g.y, 'pass'); return; }
  const k = V.leg / d, spot = findFreeSpot(sim.world, z.x + (g.x - z.x) * k, z.y + (g.y - z.y) * k, z.r, z.z, 6);
  investigate(sim, z, spot ? spot.x : g.x, spot ? spot.y : g.y, 'pass');
}

/** Keep every visitor on its way: when a leg is done (or it has stopped), send it on. */
function moveVisitors(sim) {
  for (const z of sim.zombies) {
    if (!z.visitGoal) continue;
    if (z.state === 'dead' || z.state === 'chase' || z.state === 'attack' || z.state === 'bash' || !(z.visitUntil > sim.time) || Math.hypot(z.visitGoal.x - z.x, z.visitGoal.y - z.y) < 4) { delete z.visitGoal; continue; }
    const underway = z.state === 'investigate' && !z.searching && z.goal && Math.hypot(z.goal.x - z.x, z.goal.y - z.y) > 3;
    if (!underway) legOf(sim, z);
  }
}

/**
 * Every couple of seconds: lights draw, and the night's visitors are sent.
 * @param {any} sim
 * @param {number} dt
 * @returns {void}
 */
export function stepPressure(sim, dt) {
  const pr = sim.pressure, P = sim.data.files.pressure.light;
  if (!pr) return;
  pr.t += dt;
  if (pr.t < P.everySeconds) return;
  pr.t -= P.everySeconds;
  if (sim.player.dead) return;
  drawToLight(sim);
  sendVisitors(sim);
  moveVisitors(sim);
}

/**
 * Put a saved record back. A save from before this milestone has none: it is treated as if tonight's visitors had been sent already.
 * @param {any} sim
 * @param {any|undefined} st
 * @returns {void}
 */
export function restorePressure(sim, st) {
  if (st) { sim.pressure = { t: st.t, night: st.night, visits: (st.visits || []).map((v) => ({ ...v })) }; return; }
  initPressure(sim);
  sim.pressure.night = nightOf(sim);
}
