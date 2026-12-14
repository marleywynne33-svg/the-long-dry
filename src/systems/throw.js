/**
 * Throwing a lure (G; MILESTONE3.md). Hold G to aim, let go to throw an Empty bottle, or an Empty can
 * if you have no bottle (or the one picked with "Throw this next"). Range 12 m, wind-up 0.4 s,
 * stamina 3. A wall, closed door or window stops it and it drops on your side. A bottle smashes
 * (14 m of noise, gone); a can clatters (10 m, and lies where it lands to be picked up again). The
 * noise comes from the landing spot with the usual muffling; the throw itself makes no sound.
 */
import { firstCrossing } from '../world/lineofsight.js';
import { takeFromList, itemDef } from '../entities/items.js';
import { emitNoise } from './noise.js';
import { putOnFloor } from './containers.js';
import { cancelActions } from './actions.js';
import { syncHands } from './inventory.js';

/**
 * The lure that would be thrown next: the chosen kind if you carry one, else a bottle, else a can.
 * @param {any} sim
 * @returns {any|null}
 */
export function lureItem(sim) {
  const p = sim.player, T = sim.data.files.gear.throw;
  const order = p.lure ? [p.lure, ...T.order] : T.order;
  for (const id of order) {
    const it = p.inv.find((i) => i.id === id && !i.slot);
    if (it) return it;
  }
  return null;
}

/**
 * Where a throw aimed at (tx, ty) lands: no further than 12 m, and short of the first wall, closed
 * door or window in the way (fences are thrown over).
 * @param {any} sim
 * @param {number} tx
 * @param {number} ty
 * @returns {{x:number, y:number, blocked:boolean, dist:number}}
 */
export function throwLanding(sim, tx, ty) {
  const p = sim.player, T = sim.data.files.gear.throw;
  let dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
  if (d < 1e-6) { dx = Math.cos(p.facing); dy = Math.sin(p.facing); d = 1; }
  const want = Math.max(T.minDistance, Math.min(T.range, d));
  const ex = p.x + (dx / d) * want, ey = p.y + (dy / d) * want;
  const k = firstCrossing(sim.world, p.x, p.y, ex, ey, 'sound', p.z);
  if (k >= 1) return { x: ex, y: ey, blocked: false, dist: want };
  const at = Math.max(0, k * want - T.holdBack);
  return { x: p.x + (dx / d) * at, y: p.y + (dy / d) * at, blocked: true, dist: at };
}

/**
 * Start a throw toward a point. Says why not if there is nothing to throw.
 * @param {any} sim
 * @param {{x:number, y:number}} target
 * @returns {boolean}
 */
export function startThrow(sim, target) {
  const p = sim.player, T = sim.data.files.gear.throw;
  if (p.dead || p.down || p.action || p.throwing) return false;
  const it = lureItem(sim);
  if (!it) { sim.bus.emit('message', { text: sim.data.files.text.inventory.why.nothingToThrow, tone: 'info' }); return false; }
  cancelActions(sim, 'attack');
  p.stamina = Math.max(0, p.stamina - T.stamina * (p.load ? p.load.stamina : 1));
  p.facing = p.prevFacing = Math.atan2(target.y - p.y, target.x - p.x);
  p.throwing = { t: 0, windup: T.windup, uid: it.uid, id: it.id, x: target.x, y: target.y };
  sim.bus.emit('throwStart', { id: it.id, x: p.x, y: p.y });
  return true;
}

/**
 * Advance a throw being wound up and every lure in the air.
 * @param {any} sim
 * @param {number} dt
 * @returns {void}
 */
export function stepThrows(sim, dt) {
  const p = sim.player, T = sim.data.files.gear.throw;
  if (!sim.projectiles) sim.projectiles = [];
  const th = p.throwing;
  if (th) {
    if (p.dead || p.down) p.throwing = null;
    else if ((th.t += dt) >= th.windup) {
      p.throwing = null;
      p.thrownAt = sim.time;
      // Aimed again at release, from where you stand now.
      const land = throwLanding(sim, th.x, th.y);
      const it = takeFromList(sim, p.inv, th.uid, 1);
      if (it) {
        syncHands(sim);
        const kind = itemDef(sim.data, it.id).throw;
        sim.projectiles.push({ item: it, kind, x0: p.x, y0: p.y, x1: land.x, y1: land.y, t: 0, dur: Math.max(0.15, land.dist / T.speed), arc: T.arcHeight * land.dist });
        sim.bus.emit('thrown', { id: it.id, x: land.x, y: land.y });
      }
    }
  }
  for (let i = sim.projectiles.length - 1; i >= 0; i--) {
    const pr = sim.projectiles[i];
    pr.t += dt;
    if (pr.t < pr.dur) continue;
    sim.projectiles.splice(i, 1);
    land(sim, pr);
  }
}

/** A lure comes down: noise from where it lands; a bottle is gone, a can lies there. */
function land(sim, pr) {
  const K = sim.data.files.gear.throw.kinds[pr.kind] || sim.data.files.gear.throw.kinds.can;
  if (!K.breaks) putOnFloor(sim, pr.item, pr.x1, pr.y1);
  sim.bus.emit('lureLanded', { kind: pr.kind, id: pr.item.id, x: pr.x1, y: pr.y1, radius: K.noise });
  emitNoise(sim, pr.x1, pr.y1, K.noise, pr.kind === 'bottle' ? 'bottleSmash' : 'canClatter');
}

/**
 * Where a lure in the air is now (for drawing): position and height in metres.
 * @param {any} pr projectile
 * @returns {{x:number, y:number, z:number}}
 */
export function projectileAt(pr) {
  const k = Math.min(1, pr.t / pr.dur);
  return { x: pr.x0 + (pr.x1 - pr.x0) * k, y: pr.y0 + (pr.y1 - pr.y0) * k, z: 1.3 * (1 - k) + 0.1 + 4 * pr.arc * k * (1 - k) };
}
