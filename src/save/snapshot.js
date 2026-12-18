/**
 * A running simulation as plain data, and back (Milestone 5, saving). The world itself (terrain,
 * walls, furniture, props) is never saved: it is rebuilt from the seed and the map, so a save holds
 * only what changes while you play: the clock, the random generator, you, every zombie, what is in
 * the containers and on the floor, and the state of every door and window.
 *
 * Loading creates a fresh simulation (so every system is wired up as normal) and then overwrites
 * its state in place; several systems keep a handle on sim.player in their event handlers, so
 * objects are emptied and refilled, never swapped. What you were in the middle of (queued actions,
 * a swing, a throw winding up) is cancelled. Live references are saved as indexes and joined up
 * again: a bashing zombie's door or window, a dead zombie's body container, the weapon in your hand.
 */
import { getState, setState } from '../core/random.js';
import { encode, decode } from './encode.js';
import { syncHands } from '../systems/inventory.js';
import { getContainer } from '../systems/containers.js';
import { setDoorOpen } from '../world/doors.js';
import { newSkills } from '../systems/skills.js';
import { takeAway } from '../systems/dismantle.js';
import { snapshotBuilt, restoreBuilt } from '../systems/building.js';
import { snapshotUtil, restoreUtil } from '../systems/utilities.js';
import { restorePressure } from '../systems/pressure.js';
import { fitOldLayout } from './migrate4.js';

/** The top-level state of sim that a save holds. */
export const SAVED_KEYS = ['rng', 'clock', 'player', 'tick', 'time', 'zombies', 'nextZombieId', 'nextUid', 'nextWound', 'projectiles', 'noises', 'ripples', 'log', 'logGate', 'lastRippleMsg', 'toldHowToStop', 'spoilT', 'god', 'hitPause', 'stats', 'containers', 'floor', 'flags', 'death', 'explored', 'known', 'markers', 'nextMarker', 'skills', 'removed', 'traps', 'nextTrap', 'built', 'util', 'pressure'];

/** Saved keys that only exist once the game has first used them (a load must not invent them). */
export const LAZY_KEYS = ['nextTrap', 'nextWound', 'logGate', 'lastRippleMsg', 'toldHowToStop', 'spoilT', 'flags', 'projectiles'];

/** The top-level state of sim that a load rebuilds or recomputes instead (a test makes sure nothing is in neither list). */
export const REBUILT_KEYS = ['exploredCols', 'exploredRows', 'data', 'seedText', 'seed', 'bus', 'world', 'focus', 'scenario', 'pathBudget', 'opts', 'beds', 'water', 'startState', 'crowdGrid', 'baseRooms'];

/** A door or window as an index, so it can be found again in the rebuilt world. */
function refOf(w, b) {
  const di = w.doors.indexOf(b);
  if (di >= 0) return { t: 'door', i: di };
  const wi = w.windows.indexOf(b);
  if (wi >= 0) return { t: 'window', i: wi };
  const si = (w.structs || []).indexOf(b);
  return si >= 0 ? { t: 'struct', i: si } : null;
}

/** The door or window an index names. */
function derefOf(w, r) {
  if (!r) return null;
  return r.t === 'door' ? w.doors[r.i] : r.t === 'struct' ? w.structs[r.i] : w.windows[r.i];
}

/** Empty an object (or array) and fill it with another's contents, keeping the same object. */
function refill(target, source) {
  if (Array.isArray(target)) { target.length = 0; for (const x of source) target.push(x); return; }
  for (const k of Object.keys(target)) delete target[k];
  Object.assign(target, source);
}

/**
 * Capture everything that changes. Does not change the simulation.
 * @param {any} sim
 * @returns {any} plain, JSON-safe data
 */
export function snapshotSim(sim) {
  const w = sim.world, p = sim.player;
  const zombies = sim.zombies.map((z) => {
    const c = { ...z };
    if (c.bash && c.bash.ref) c.bash = { ...c.bash, ref: refOf(w, c.bash.ref) };
    return encode(c, 'zombie ' + z.id);
  });
  // You: everything except what is in progress, and the weapon (it is the item in your main hand).
  const you = encode({ ...p, weapon: null, queue: [], action: null, throwing: null }, 'player');
  const containers = [...sim.containers.values()]
    .filter((c) => c.kind === 'body' || c.rolled || c.searched)
    .sort((a, b) => (a.id < b.id ? -1 : 1))
    .map((c) => ({ id: c.id, rolled: c.rolled, searched: c.searched, items: encode(c.items, 'container ' + c.id) }));
  const floor = [...sim.floor.values()]
    .filter((c) => c.items.length)
    .sort((a, b) => (a.id < b.id ? -1 : 1))
    .map((c) => ({ id: c.id, items: encode(c.items, 'floor ' + c.id) }));
  return {
    rng: getState(sim.rng),
    clock: encode({ ...sim.clock }, 'clock'),
    player: you,
    tick: sim.tick, time: sim.time,
    zombies,
    nextZombieId: sim.nextZombieId, nextUid: sim.nextUid, nextWound: sim.nextWound,
    projectiles: sim.projectiles ? encode(sim.projectiles, 'projectiles') : undefined,
    noises: encode(sim.noises || [], 'noises'),
    ripples: encode(sim.ripples || [], 'ripples'),
    log: encode(sim.log || [], 'log'),
    logGate: sim.logGate ? encode(sim.logGate, 'logGate') : undefined,
    lastRippleMsg: sim.lastRippleMsg,
    toldHowToStop: sim.toldHowToStop,
    spoilT: sim.spoilT,
    god: !!sim.god, hitPause: sim.hitPause || 0,
    stats: encode({ ...sim.stats }, 'stats'),
    flags: sim.flags ? encode({ ...sim.flags }, 'flags') : undefined,
    death: sim.death ? encode(sim.death, 'death') : null,
    skills: encode(sim.skills, 'skills'), removed: [...sim.removed], built: snapshotBuilt(sim), util: snapshotUtil(sim), pressure: { t: sim.pressure.t, night: sim.pressure.night, visits: sim.pressure.visits.map((v) => ({ ...v })) }, traps: sim.traps.map((t) => ({ ...t })), nextTrap: sim.nextTrap,
    explored: encode(sim.explored, 'explored'), known: [...sim.known], markers: encode(sim.markers, 'markers'), nextMarker: sim.nextMarker,
    containers, floor,
    // Milestone 6B: this save numbers the upstairs doors, windows and furniture (see save/migrate4.js).
    floors: 2,
    doors: w.doors.map((d) => ({ open: d.open, swing: d.swing, anim: d.anim, animPrev: d.animPrev, hp: d.hp, broken: d.broken, shake: d.shake, locked: d.locked, bar: d.bar ? structuredClone(d.bar) : null, spl: d.splinters || 0 })),
    windows: w.windows.map((x) => ({ hp: x.hp, broken: x.broken, shake: x.shake, bar: x.bar ? structuredClone(x.bar) : null, spl: x.splinters || 0 })),
  };
}

/**
 * Lay a snapshot over a freshly created simulation (made with the same seed, map and options).
 * @param {any} sim
 * @param {any} st a snapshot (as made by snapshotSim, after a round trip through JSON)
 * @returns {void}
 */
export function restoreSim(sim, st) {
  const w = sim.world;
  // A save from before upper floors numbered its built doors and furniture straight after the ground floor.
  fitOldLayout(w, st);
  // What people built goes back first, in the order it was made: it adds doors, furniture and containers that the rest of the save refers to by number.
  restoreBuilt(sim, st.built);
  if (st.doors.length !== w.doors.length || st.windows.length !== w.windows.length) throw new Error('This save does not fit the map (' + st.doors.length + ' doors, the map has ' + w.doors.length + ').');
  setState(sim.rng, st.rng);
  refill(sim.clock, decode(st.clock));
  sim.tick = st.tick; sim.time = st.time;
  sim.nextZombieId = st.nextZombieId; sim.nextUid = st.nextUid;
  // Fields a game only creates once it first needs them: copied if the saved game had them, else removed.
  for (const k of LAZY_KEYS) {
    if (st[k] === undefined) delete sim[k];
    else sim[k] = typeof st[k] === 'object' && st[k] !== null ? decode(st[k]) : st[k];
  }
  sim.god = st.god; sim.hitPause = st.hitPause;
  refill(sim.stats, decode(st.stats));
  refill(sim.log, decode(st.log));
  sim.noises = decode(st.noises);
  sim.ripples = decode(st.ripples);
  sim.death = st.death ? decode(st.death) : null;
  // The world's moving parts. A door's collision leaf comes from setDoorOpen; a broken one has none.
  st.doors.forEach((s, i) => {
    if (!s) return;
    const d = w.doors[i];
    Object.assign(d, { anim: s.anim, animPrev: s.animPrev, hp: s.hp, broken: s.broken, shake: s.shake, locked: s.locked, bar: s.bar || null, splinters: s.spl || 0 });
    setDoorOpen(w, d, s.open, s.swing);
    if (d.broken) d.leafRect = null;
  });
  st.windows.forEach((s, i) => { if (s) Object.assign(w.windows[i], s, { bar: s.bar || null, splinters: s.spl || 0 }); });
  // You (a save from before upper floors has you on the ground, off the stairs).
  refill(sim.player, decode(st.player));
  if (sim.player.stair === undefined) { sim.player.stair = -1; sim.player.h = (sim.player.z || 0) * (w.storey || 2.7); sim.player.prevH = sim.player.h; }
  syncHands(sim);
  // Zombies, then the bodies that hold things.
  const zs = st.zombies.map((z) => {
    const d = decode(z);
    if (d.bash && d.bash.ref) d.bash.ref = derefOf(w, d.bash.ref);
    if (d.stair === undefined) { d.stair = -1; d.h = (d.z || 0) * (w.storey || 2.7); d.prevH = d.h; }
    return d;
  });
  refill(sim.zombies, zs);
  for (const c of st.containers) {
    const box = sim.containers.get(c.id) || getContainer(sim, c.id);
    if (!box) throw new Error('This save holds a container (' + c.id + ') that the map does not have.');
    box.rolled = c.rolled; box.searched = c.searched; box.items = decode(c.items);
  }
  // Furniture taken apart stays gone (after the containers, which may include one that was then taken apart).
  sim.removed.length = 0;
  for (const id of st.removed || []) { const f = w.furniture[id]; if (f) takeAway(sim, f); }
  sim.floor.clear();
  for (const c of st.floor) {
    const [tx, ty] = c.id.slice(6).split(',').map(Number);
    getContainer(sim, c.id).items = decode(c.items);
    void tx; void ty;
  }
  // What you have seen and marked (a save from before the map screen has none: you start with nothing).
  if (st.explored && decode(st.explored).length === sim.explored.length) sim.explored.set(decode(st.explored));
  sim.known = Array.isArray(st.known) ? [...st.known] : [];
  sim.markers = st.markers ? decode(st.markers) : [];
  sim.nextMarker = st.nextMarker || 1 + sim.markers.reduce((n, m) => Math.max(n, m.id), 0);
  // Milestone 6: what a game that has not learned or built anything yet holds. (Later phases add their parts here.)
  refill(sim.skills, st.skills ? decode(st.skills) : newSkills());
  restoreUtil(sim, st.util);
  restorePressure(sim, st.pressure);
  sim.traps = (st.traps || []).map((t) => ({ ...t }));
  sim.focus = null;
}
