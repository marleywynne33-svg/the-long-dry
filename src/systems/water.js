/**
 * Water (MILESTONE4.md): the kitchen, bathroom and laundry taps (on the mains, which fail on a seeded day: Milestone 6),
 * the rainwater tank (a real amount, 40 to 80 L from the seed), rain collectors, the stock trough and the creek's waterholes. At a tap, the tank or a
 * waterhole you can drink (-25 thirst a drink, 2 s) or fill an Empty bottle (3 s); at any of them,
 * and the trough, you can splash yourself to cool down. Taps and the tank are safe; creek water can
 * make you sick, and so can a bottle filled there.
 */
import { segmentBlocked } from '../world/lineofsight.js';
import { nearestPoint, getContainer } from './containers.js';
import { addNeed } from './needs.js';
import { catchStomachBug } from './illness.js';
import { splash } from './heat.js';
import { makeItem, takeFromList, addToList } from '../entities/items.js';
import { chance } from '../core/random.js';
import { tankLitres } from './schedule.js';

/**
 * Find the water sources in the world: sim.water by id ('f:<furniture>', 'w:<prop>', 'creek:x,y').
 * @param {any} sim
 * @returns {void}
 */
export function initWater(sim) {
  const W = sim.data.files.water, w = sim.world;
  /** @type {Map<string, any>} */
  const all = new Map();
  for (const f of w.furniture) {
    const name = W.taps[f.type];
    if (name) all.set('f:' + f.id, { id: 'f:' + f.id, kind: 'tap', name, box: f.collide.slice(), drink: true, safe: true, main: true });
  }
  for (const p of w.props) {
    const k = W.props[p.type];
    if (!k) continue;
    const r = p.collide && p.collide.rect ? p.collide.rect : [p.x - 1.15, p.y - 1.15, p.x + 1.15, p.y + 1.15];
    const tank = p.type === 'water_tank', T = sim.data.files.utilities.tank;
    all.set('w:' + p.id, { id: 'w:' + p.id, kind: tank ? 'tank' : 'trough', name: k.name, box: r.slice(), drink: k.drink, safe: true, ...(tank ? { litres: tankLitres(sim.seed, T, p.id), capacity: T.capacity } : {}) });
  }
  const nav = w.nav;
  for (let i = 0; i < nav.water.length; i++) {
    if (!nav.water[i]) continue;
    const x = i % nav.width, y = (i - x) / nav.width;
    all.set('creek:' + x + ',' + y, { id: 'creek:' + x + ',' + y, kind: 'creek', name: W.creekName, box: [x, y, x + 1, y + 1], drink: true, safe: false });
  }
  sim.water = all;
}

/**
 * The water source for an id, or null.
 * @param {any} sim
 * @param {string} id
 * @returns {any|null}
 */
export function waterSource(sim, id) {
  return (sim.water && sim.water.get(id)) || null;
}

/**
 * Within reach (1.6 m, nothing solid between)?
 * @param {any} sim
 * @param {any} src
 * @returns {boolean}
 */
export function waterInReach(sim, src) {
  const p = sim.player, n = nearestPoint(src, p.x, p.y);
  if (n.d > sim.data.files.loot.reach) return false;
  const cx = (src.box[0] + src.box[2]) / 2, cy = (src.box[1] + src.box[3]) / 2;
  const ix = n.x + Math.sign(cx - n.x) * 0.05, iy = n.y + Math.sign(cy - n.y) * 0.05;
  return !segmentBlocked(sim.world, p.x, p.y, ix, iy, 'sound', p.z);
}

/**
 * The nearest water source within reach, or null (for E at the tank or the creek).
 * @param {any} sim
 * @returns {any|null}
 */
export function waterNearby(sim) {
  const p = sim.player;
  let best = null, bd = Infinity;
  for (const s of sim.water.values()) {
    const n = nearestPoint(s, p.x, p.y);
    if (n.d < bd && n.d <= sim.data.files.loot.reach && waterInReach(sim, s)) { bd = n.d; best = s; }
  }
  return best;
}

/**
 * Why a water action cannot be done, or null.
 * @param {any} sim
 * @param {any} src
 * @param {'drinkWater'|'fillBottle'|'splash'} kind
 * @returns {string|null} reason key (text.json inventory.why)
 */
export function waterBlocked(sim, src, kind) {
  if (!src) return 'gone';
  if (!waterInReach(sim, src)) return 'outOfReach';
  if ((kind === 'drinkWater' || kind === 'fillBottle') && !src.drink) return 'notDrinking';
  if (kind === 'fillBottle' && !sim.player.inv.some((i) => i.id === 'empty_bottle' && !i.slot)) return 'noBottle';
  if (src.main && sim.util && sim.util.waterOut) return 'tapDry';
  if (src.litres !== undefined && src.litres + 1e-9 < litresFor(sim, kind)) return 'sourceEmpty';
  if (kind === 'splash' && sim.clock.minutes - (sim.player.splashedAt ?? -1e9) < sim.data.files.needs.heat.splashEveryMinutes) return 'splashedLately';
  return null;
}

/**
 * How many litres one go at a tank or collector takes: a drink, a bottle, a splash.
 * @param {any} sim
 * @param {'drinkWater'|'fillBottle'|'splash'} kind
 * @returns {number}
 */
export function litresFor(sim, kind) {
  const T = sim.data.files.utilities.tank;
  return kind === 'drinkWater' ? T.drink : kind === 'fillBottle' ? T.bottle : T.splash;
}

/**
 * Do a water action now that its bar has filled.
 * @param {any} sim
 * @param {string} id
 * @param {'drinkWater'|'fillBottle'|'splash'} kind
 * @returns {{ok:boolean, why?:string}}
 */
export function useWater(sim, id, kind) {
  const src = waterSource(sim, id), why = waterBlocked(sim, src, kind);
  if (why) return { ok: false, why };
  const W = sim.data.files.water;
  if (src.litres !== undefined) src.litres = Math.max(0, src.litres - litresFor(sim, kind));
  if (kind === 'drinkWater') {
    addNeed(sim, 'thirst', W.drink);
    if (!src.safe && chance(sim.rng, W.unsafeChance)) catchStomachBug(sim, 'water');
    sim.bus.emit('drank', { id: 'water', name: src.name, hunger: 0, thirst: W.drink, source: src.kind, finished: false });
  } else if (kind === 'fillBottle') {
    const empty = sim.player.inv.find((i) => i.id === 'empty_bottle' && !i.slot);
    takeFromList(sim, sim.player.inv, empty.uid, 1);
    const full = makeItem(sim, 'water_bottle');
    if (!src.safe) full.unsafe = true;
    addToList(sim.data, sim.player.inv, full);
    sim.bus.emit('bottleFilled', { source: src.kind, name: src.name });
  } else splash(sim);
  return { ok: true };
}

/**
 * The tap on a container (a sink), if it has one: for the right-click menu.
 * @param {any} sim
 * @param {string} containerId
 * @returns {any|null}
 */
export function tapOn(sim, containerId) {
  return getContainer(sim, containerId) ? waterSource(sim, containerId) : null;
}
