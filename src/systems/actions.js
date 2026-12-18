/**
 * Timed actions (MILESTONE3.md): searching, moving items, equipping, wearing, opening tins, eating,
 * drinking; since Milestone 4 also drinking at taps, first aid and tearing clothes into rags. They queue; the first runs while a bar fills over the player's head. Nothing changes
 * until the bar is full, and then everything changes at once, so cancelling (moving, being hurt,
 * attacking, shoving, Esc) can never lose or copy an item. A zombie coming into view does not
 * cancel: it drops the game to 1x and warns in the log.
 */
import { getContainer, markSearched, inReach, itemReachable } from './containers.js';
import { pickUp } from './items.js';
import { useWater } from './water.js';
import { treatSeconds, applyTreatment, tearIntoRags } from './firstaid.js';
import { passTime } from './pastime.js';
import { moveItem, moveBlocked } from './inventory.js';
import { openTin, eat, drink, equip, unequip, refillTorch, carried, tinTool } from './useitems.js';
import { itemDef, unitWeight } from '../entities/items.js';
import { emitNoise } from './noise.js';
import { forceDoor, doorInReach as inReachOfDoor } from './interact.js';
import { dropToNormalSpeed } from '../core/time.js';
import { minutesLeft, trackReading, finishReading } from './books.js';
import { barricadeSeconds, putUp, takeOff, workNoise, isBarricaded } from './barricade.js';
import { dismantleSeconds, dismantleNoise, dismantle, furnitureById } from './dismantle.js';
import { craftSeconds, craftNoise, craft, recipeById } from './crafting.js';
import { setTrap } from './traps.js';
import { build, buildSeconds, buildNoise, structureDef, takeDown, builtRecord } from './building.js';
import { isUtilKind, utilSeconds, utilStart, utilFinish } from './utilactions.js';

/**
 * How long an action takes, in seconds.
 * @param {any} sim
 * @param {any} a action
 * @returns {number}
 */
export function actionSeconds(sim, a) {
  const S = sim.data.files.actions.seconds;
  switch (a.kind) {
    case 'search': return S.search;
    case 'move': {
      const list = a.from === 'inv' ? sim.player.inv : (getContainer(sim, a.from) || { items: [] }).items;
      const it = list.find((s) => s.uid === a.uid);
      const kg = it ? unitWeight(itemDef(sim.data, it.id), it) * Math.min(it.qty, a.qty ?? it.qty) : 0;
      return Math.min(S.moveMax, S.moveBase + S.movePerKg * kg);
    }
    case 'equip': {
      const it = carried(sim, a.uid), d = it && itemDef(sim.data, it.id);
      if (d && d.weapon && (a.slot || 'main') === 'main') return S.equip;
      return d && d.bag ? S.wearBag : d && d.category === 'clothing' ? S.wear : S.equip;
    }
    case 'unequip': {
      const it = carried(sim, a.uid), d = it && itemDef(sim.data, it.id);
      return d && d.bag ? S.takeOffBag : d && d.category === 'clothing' ? S.takeOff : S.unequip;
    }
    // Picking up a weapon from the floor with E and readying it: 0.8 s in all (MILESTONE4.md).
    case 'swap': return S.swap;
    case 'openTin': return tinTool(sim) === 'opener' ? S.openTinOpener : S.openTinKnife;
    case 'drinkWater': return sim.data.files.water.drinkSeconds;
    case 'fillBottle': return sim.data.files.water.fillSeconds;
    case 'splash': return sim.data.files.needs.heat.splashSeconds;
    case 'eat': return S.eat;
    case 'drink': return S.drink;
    case 'refill': return S.refill;
    case 'force': return S.force;
    case 'treat': return treatSeconds(sim, a.how);
    case 'tear': return sim.data.files.treatment.tearRags.seconds;
    case 'pastime': return sim.data.files.needs.boredom.seconds;
    case 'read': { const it = carried(sim, a.uid); return it ? minutesLeft(sim, it) : 1; }
    case 'barricade': return barricadeSeconds(sim, a.what);
    case 'unbar': return barricadeSeconds(sim, 'remove');
    case 'dismantle': { const f = furnitureById(sim, a.fid); return f ? dismantleSeconds(sim, f) : 1; }
    case 'craft': { const r = recipeById(sim, a.id); return r ? craftSeconds(sim, r) : 1; }
    case 'setTrap': return sim.data.files.crafting.trap.setSeconds;
    case 'build': { const d = structureDef(sim, a.sid); return d ? buildSeconds(sim, d) : 1; }
    case 'takeDown': { const rec = builtRecord(sim, a.what, a.ref); return rec && rec.kind === 'generator' ? sim.data.files.utilities.generator.pickUpSeconds : barricadeSeconds(sim, 'remove'); }
    default: return isUtilKind(a.kind) ? utilSeconds(sim, a) : 1;
  }
}

/**
 * Add an action to the queue. Returns false (and says why) if the queue is full.
 * @param {any} sim
 * @param {any} a {kind, ...} with what it needs (cid, from, to, uid, qty, slot)
 * @returns {boolean}
 */
export function queueAction(sim, a) {
  const p = sim.player;
  if (!p.queue) p.queue = [];
  if (p.dead || p.down) return false;
  if (p.queue.length >= sim.data.files.actions.maxQueue) {
    sim.bus.emit('message', { text: sim.data.files.text.inventory.why.queueFull, tone: 'info' });
    return false;
  }
  p.queue.push({ ...a, t: 0, dur: 0, started: false });
  if (p.queue.length === 1) start(sim);
  return true;
}

/** Begin the action at the head of the queue: its length is fixed now, and noisy ones make noise. */
function start(sim) {
  const a = sim.player.queue[0];
  if (!a) return;
  a.started = true;
  a.t = 0;
  // Tiredness, pain and hurt arms make everything take longer (player.mods).
  const N = sim.data.files.actions.noise, p = sim.player;
  a.dur = actionSeconds(sim, a) * (p.mods ? p.mods.actions : 1);
  // A book remembers how far you got; the action's own length is the part still to read.
  if (a.kind === 'read') { const it = carried(sim, a.uid); a.read0 = it ? Math.min(1, it.read || 0) : 0; a.total = sim.data.files.skills.reading.minutes * (p.mods ? p.mods.actions : 1); }
  if (a.kind === 'search') emitNoise(sim, p.x, p.y, N.search, 'search');
  if (a.kind === 'force') emitNoise(sim, p.x, p.y, N.forceDoor, 'forceDoor');
  if (a.kind === 'craft') craftNoise(sim, a.id);
  if (a.kind === 'build') buildNoise(sim, a.sid, a.spot);
  if (a.kind === 'takeDown') { const rec = builtRecord(sim, a.what, a.ref); if (!rec || rec.kind !== 'generator') emitNoise(sim, p.x, p.y, sim.data.files.barricades.remove.noise, 'hammer'); }
  if (isUtilKind(a.kind)) utilStart(sim, a);
  if (a.kind === 'dismantle') { const f = furnitureById(sim, a.fid); if (f) dismantleNoise(sim, f); }
  if (a.kind === 'barricade' || a.kind === 'unbar') { const b = barrierOf(sim, a); if (b) workNoise(sim, a.kind === 'unbar' ? 'remove' : a.what, b); }
  if (a.kind === 'openTin' && tinTool(sim) === 'knife') emitNoise(sim, p.x, p.y, N.openTinKnife, 'tinKnife');
  sim.bus.emit('actionStart', { kind: a.kind, dur: a.dur });
}

/**
 * Cancel every queued action. Nothing they would have done happens.
 * @param {any} sim
 * @param {string} cause move | hurt | attack | shove | esc | down
 * @returns {boolean} true if anything was cancelled
 */
export function cancelActions(sim, cause) {
  const q = sim.player.queue;
  if (!q || !q.length) return false;
  const kind = q[0].kind;
  if (kind === 'read' && cause !== 'dead') {
    const it = carried(sim, q[0].uid), T = sim.data.files.text.skills;
    if (it && (it.read || 0) < 1) sim.bus.emit('message', { text: T.bookStopped.replace('{done}', String(Math.round((it.read || 0) * sim.data.files.skills.reading.minutes))).replace('{total}', String(sim.data.files.skills.reading.minutes)), tone: 'info' });
  }
  q.length = 0;
  sim.bus.emit('actionsCancelled', { cause, kind });
  return true;
}

/**
 * The door or window an action points at ({bt: 'door'|'window', i: index}). (Not `t`: an action's own `t` is how long it has run.)
 * @param {any} sim
 * @param {any} a
 * @returns {any|null}
 */
export function barrierOf(sim, a) {
  return (a.bt === 'door' ? sim.world.doors[a.i] : sim.world.windows[a.i]) || null;
}

/** Say why an action could not finish. */
function refuse(sim, why) {
  const t = sim.data.files.text.inventory.why;
  sim.bus.emit('message', { text: t[why] || t.gone, tone: 'warn' });
}

/** Do what a finished action does. */
function finish(sim, a) {
  switch (a.kind) {
    case 'search': {
      const c = getContainer(sim, a.cid);
      if (!c) return refuse(sim, 'gone');
      if (!inReach(sim, c)) return refuse(sim, 'outOfReach');
      markSearched(sim, c);
      return;
    }
    case 'move': {
      const r = moveItem(sim, a.from, a.to, a.uid, a.qty);
      if (!r.ok) return refuse(sim, r.reason);
      if (r.left > 0) sim.bus.emit('message', { text: sim.data.files.text.inventory.why[r.reason] || '', tone: 'warn' });
      return;
    }
    case 'drinkWater': case 'fillBottle': case 'splash': { const r = useWater(sim, a.id, a.kind); if (!r.ok) refuse(sim, r.why); return; }
    case 'swap': {
      const it = sim.items.find((i) => i.uid === a.uid);
      if (!it) return refuse(sim, 'gone');
      if (!itemReachable(sim, it)) return refuse(sim, 'outOfReach');
      pickUp(sim, it);
      return;
    }
    case 'equip': { const r = equip(sim, a.uid, a.slot); if (!r.ok) refuse(sim, r.why); return; }
    case 'unequip': { const r = unequip(sim, a.uid); if (!r.ok) refuse(sim, r.why); return; }
    case 'openTin': { const r = openTin(sim, a.uid); if (!r.ok) refuse(sim, r.why); return; }
    case 'eat': case 'drink': {
      // After opening a tin the opened one may be a new stack: eat from that.
      let uid = a.uid;
      const it = carried(sim, uid);
      if (a.itemId && (!it || (it.id === a.itemId && !it.open && itemDef(sim.data, it.id).tags.includes('tin')))) {
        const o = sim.player.inv.find((i) => i.id === a.itemId && i.open);
        if (o) uid = o.uid;
      }
      const r = a.kind === 'eat' ? eat(sim, uid) : drink(sim, uid);
      if (!r.ok) refuse(sim, r.why);
      return;
    }
    case 'refill': { const r = refillTorch(sim, a.uid); if (!r.ok) refuse(sim, r.why); return; }
    case 'force': {
      const d = sim.world.doors[a.index];
      if (!d || !d.locked) return refuse(sim, 'gone');
      if (!inReachOfDoor(sim, d)) return refuse(sim, 'outOfReach');
      if (isBarricaded(d)) return refuse(sim, 'barricaded');
      if (!sim.player.inv.some((i) => i.id === 'crowbar')) return refuse(sim, 'needCrowbar');
      forceDoor(sim, d);
      return;
    }
    case 'treat': { const r = applyTreatment(sim, a.how, a.wound); if (!r.ok) refuse(sim, r.why); return; }
    case 'tear': { const r = tearIntoRags(sim, a.uid); if (!r.ok) refuse(sim, r.why); return; }
    case 'pastime': { const r = passTime(sim, a.uid); if (!r.ok) refuse(sim, r.why); return; }
    case 'read': { const r = finishReading(sim, a.uid); if (!r.ok) refuse(sim, r.why); return; }
    case 'barricade': { const b = barrierOf(sim, a); if (!b) return refuse(sim, 'gone'); const r = putUp(sim, a.what, b); if (!r.ok) refuse(sim, r.why); return; }
    case 'build': { const r = build(sim, a.sid, a.spot); if (!r.ok) refuse(sim, r.why); return; }
    case 'takeDown': { const rec = builtRecord(sim, a.what, a.ref); const r = takeDown(sim, rec); if (!r.ok) refuse(sim, r.why); return; }
    case 'setTrap': { const r = setTrap(sim, a.uid); if (!r.ok) refuse(sim, r.why); return; }
    case 'craft': { const r = craft(sim, a.id); if (!r.ok) refuse(sim, r.why); return; }
    case 'dismantle': { const r = dismantle(sim, a.fid); if (!r.ok) refuse(sim, r.why); return; }
    case 'unbar': { const b = barrierOf(sim, a); if (!b) return refuse(sim, 'gone'); const r = takeOff(sim, b); if (!r.ok) refuse(sim, r.why); return; }
    default: if (isUtilKind(a.kind)) { const r = utilFinish(sim, a); if (!r.ok) refuse(sim, r.why); } return undefined;
  }
}

/**
 * Advance the queue by one step. Called after player control, so a step with movement has already
 * cancelled it.
 * @param {any} sim
 * @param {number} dt
 * @returns {void}
 */
export function stepActions(sim, dt) {
  const q = sim.player.queue;
  if (!q || !q.length) return;
  const a = q[0];
  if (!a.started) start(sim);
  a.t += dt;
  if (a.kind === 'read') {
    // The book's progress is written as the minutes pass; the light going or a zombie appearing puts it down.
    const why = trackReading(sim, a);
    if (why) { q.length = 0; refuse(sim, why); sim.bus.emit('actionsCancelled', { cause: 'read', kind: 'read' }); return; }
  }
  if (a.t + 1e-9 < a.dur) return;
  q.shift();
  finish(sim, a);
  // A move that follows another (Take all) may have been made impossible; it says so when it runs.
  if (q.length) start(sim);
  else sim.bus.emit('actionsDone', {});
}

/**
 * The action running now and how far along it is, for the bar over the player's head.
 * @param {any} sim
 * doing names the words for it (a treatment says which).
 * @returns {{kind:string, doing:string, progress:number, left:number}|null}
 */
export function currentAction(sim) {
  const q = sim.player.queue;
  if (!q || !q.length) return null;
  const a = q[0];
  return { kind: a.kind, doing: a.kind === 'treat' ? a.how : a.kind, progress: a.dur > 0 ? Math.min(1, a.t / a.dur) : 0, left: q.length - 1 };
}

/**
 * Hook the queue to the rest of the game: being hurt cancels it; a zombie coming into view while
 * busy drops to 1x and warns once per action.
 * @param {any} sim
 * @returns {void}
 */
export function attachActions(sim) {
  sim.player.queue = [];
  sim.bus.on('playerHit', () => cancelActions(sim, 'hurt'));
  sim.bus.on('zombieSeen', () => {
    const q = sim.player.queue;
    if (!q.length || q[0].warned) return;
    q[0].warned = true;
    dropToNormalSpeed(sim.clock);
    sim.bus.emit('message', { text: sim.data.files.text.inventory.busySeen, tone: 'warn' });
  });
}

/**
 * Can this move start now? (Re-checked when it finishes.)
 * @param {any} sim
 * @param {any} a
 * @returns {string|null}
 */
export function whyNotMove(sim, a) {
  return moveBlocked(sim, a.from, a.to, a.uid);
}
