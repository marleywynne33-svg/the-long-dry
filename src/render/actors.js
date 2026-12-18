/**
 * Moving people: turns the simulation's player and zombies into views for src/render/character.js
 * (position and facing between steps, gait, the action under way and how far through it) and
 * keeps one depth-sorted drawable per zombie. Zombies the player cannot see fade out over 0.2 s
 * and are not drawn; a body once seen dead stays where it fell.
 */
import { makeDrawable, setBox } from './drawable.js';
import { drawCharacter } from './character.js';
import { segmentBlocked } from '../world/lineofsight.js';
import { clearLine } from '../ai/navigate.js';
import { compassToAngle } from '../world/orient.js';
import { stairLocal } from '../world/stairs.js';

const HW = 32, HH = 16, ZP = 32;

function lerpAngle(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

/**
 * Someone on the ground lies along the screen's left-right line (world north-east to south-west),
 * whichever way is nearer to how they fell: seen end-on, a body on its back reads as standing.
 * w is how far through the fall (0 upright .. 1 flat).
 * @param {number} facing
 * @param {number} w
 * @param {number} [target] the chosen lying direction (default: the nearer of the two)
 * @returns {number}
 */
export function lyingFacing(facing, w, target) {
  return lerpAngle(facing, target === undefined ? nearestLie(facing)[0] : target, Math.max(0, Math.min(1, w)));
}

/** The two lying directions, nearer to the facing first. */
function nearestLie(facing) {
  const a = -Math.PI / 4, b = (3 * Math.PI) / 4;
  const da = Math.abs(Math.atan2(Math.sin(facing - a), Math.cos(facing - a)));
  const db = Math.abs(Math.atan2(Math.sin(facing - b), Math.cos(facing - b)));
  return da <= db ? [a, b] : [b, a];
}

/**
 * Lie the way that keeps the body clear of walls, fences, furniture and props (it lies back from the
 * feet): the two screen-level directions first, then the other six. With no room anywhere the body
 * curls up short instead (v.curl), so it never lies across a bed or a bench.
 */
function chooseLie(v, sim) {
  const pref = nearestLie(v.facing), opts = [pref[0], pref[1]];
  for (let k = 0; k < 8; k++) { const a = -Math.PI + (k * Math.PI) / 4; if (!opts.some((o) => Math.abs(Math.atan2(Math.sin(o - a), Math.cos(o - a))) < 0.01)) opts.push(a); }
  v.curl = false;
  for (const t of opts) if (bodyFits(sim, v.x, v.y, t, BODY_LEN)) { v.lieLen = BODY_LEN; return t; }
  for (const t of opts) if (bodyFits(sim, v.x, v.y, t, CURLED_LEN)) { v.curl = true; v.lieLen = CURLED_LEN; return t; }
  v.curl = true; v.lieLen = CURLED_LEN;
  return pref[0];
}

const BODY_LEN = 1.7, CURLED_LEN = 0.95;

/** True when a body of this length fits behind the feet: no wall, fence, furniture, prop or water, head room included. */
function bodyFits(sim, x, y, t, len) {
  const reach = len + 0.15, hx = x - Math.cos(t) * reach, hy = y - Math.sin(t) * reach;
  return !segmentBlocked(sim.world, x, y, hx, hy, 'move', 0) && clearLine(sim.world, x, y, hx, hy, 0.16);
}

/**
 * How high to draw someone (Milestone 6B): their floor, or on a flight of stairs the top of the step they stand on (seven steps of
 * a storey), eased a little so a step up does not jump.
 * @param {any} v view (keeps the eased height in v.hs)
 * @param {any} sim
 * @param {any} b the player or a zombie
 * @param {number} dt
 * @returns {number}
 */
export function viewHeight(v, sim, b, dt) {
  const w = sim.world, S = w.storey || 2.7;
  let target = (b.z || 0) * S;
  if (b.stair >= 0 && w.stairs && w.stairs[b.stair]) {
    const s = w.stairs[b.stair], a = Math.max(0, Math.min(s.len, stairLocal(s, v.x, v.y).a));
    target = a <= 0 ? 0 : (Math.ceil((a / s.len) * s.treads - 1e-6) / s.treads) * s.storey;
  }
  if (v.hs === undefined || Math.abs(target - v.hs) > S * 0.6 || dt <= 0) v.hs = target;
  else v.hs += (target - v.hs) * Math.min(1, dt * 16);
  return v.hs;
}

function settle(v, sim) {
  const lying = v.action === 'fall' || v.action === 'down' || v.action === 'dead' || v.action === 'getup';
  if (!lying) { v.lieTarget = undefined; v.curl = false; return; }
  if (v.lieTarget === undefined) v.lieTarget = chooseLie(v, sim);
  const w = v.action === 'fall' ? v.k : v.action === 'getup' ? 1 - v.k : 1;
  v.facing = lyingFacing(v.facing, w, v.lieTarget);
}

/**
 * Fill a view from the player (action, gait, weapon).
 * @param {any} v view
 * @param {any} sim
 * @param {number} alphaT
 * @param {number} dt
 * @returns {void}
 */
export function playerView(v, sim, alphaT, dt) {
  const p = sim.player, c = sim.data.files.combat;
  v.kind = 'player';
  v.x = p.prevX + (p.x - p.prevX) * alphaT;
  v.y = p.prevY + (p.y - p.prevY) * alphaT;
  v.facing = lerpAngle(p.prevFacing, p.facing, alphaT);
  v.mode = p.mode; v.moving = p.moving; v.idleTime = p.idleTime; v.backwards = p.backwards;
  v.phase = p.prevPhase + (p.phase - p.prevPhase) * alphaT;
  v.flash = p.flash > 0 ? (p.flash / c.health.flashSeconds) * 0.5 : 0;
  v.dt = dt;
  v.h = viewHeight(v, sim, p, dt);
  const w = p.weapon ? c.weapons[p.weapon.type] : null;
  v.weapon = p.weapon ? p.weapon.type : null;
  v.weaponLength = w ? w.length : 0.85; v.weaponColour = w ? w.colour : null; v.weaponGrip = w ? w.grip : null; v.weaponHead = w ? w.head || null : null;
  v.actionKind = 'none'; v.k = 0; v.lift = 0;
  bodyLook(v, sim);
  // Asleep (or died asleep): lying on the bed.
  if (p.sleep) { sleepingView(v, sim); return; }
  if (p.dead) { v.action = 'dead'; v.k = Math.min(1, (sim.time - p.deadAt) / 0.5); settle(v, sim); return; }
  if (p.down) {
    if (p.standT > 0) { v.action = 'getup'; v.k = 1 - p.standT / c.dragDown.standSeconds; }
    else { v.action = 'down'; v.k = Math.min(1, (sim.time - (p.downAt || 0)) / 0.4); }
    settle(v, sim);
    return;
  }
  // Throwing a lure: the arm goes back, then over.
  if (p.throwing) { v.action = 'windup'; v.actionKind = 'throw'; v.k = Math.min(1, p.throwing.t / p.throwing.windup); return; }
  if (p.thrownAt !== undefined && sim.time - p.thrownAt < 0.3) { v.action = 'strike'; v.actionKind = 'throw'; v.k = (sim.time - p.thrownAt) / 0.3; return; }
  const a = p.action;
  if (!a && p.stagger > 0) { v.action = 'stagger'; v.k = 1 - p.stagger / c.health.staggerSeconds; return; }
  if (!a) { v.action = 'none'; return; }
  v.actionKind = a.kind;
  if (a.t < a.windup) { v.action = 'windup'; v.k = a.t / a.windup; }
  else if (a.t < a.windup + a.active) { v.action = 'strike'; v.k = (a.t - a.windup) / a.active; }
  else { v.action = 'recover'; v.k = Math.min(1, (a.t - a.windup - a.active) / a.recover); }
}

/** A limp from the worst hurt leg or foot; a hunch when exhausted or very ill (MILESTONE4.md). */
function bodyLook(v, sim) {
  const p = sim.player;
  let limp = 0, side = 0;
  for (const w of p.wounds || []) {
    if (!/Leg$|Foot$/.test(w.part)) continue;
    const k = w.type === 'fracture' ? (w.splinted ? 0.7 : 1) : 0.55;
    if (k > limp) { limp = k; side = w.part.startsWith('left') ? 0 : 1; }
  }
  v.limp = limp; v.limpSide = side;
  const n = p.needs || {};
  v.hunch = n.tiredness >= 70 || n.sickness >= 75 ? 1 : n.tiredness >= 50 || n.sickness >= 50 ? 0.45 : 0;
}

/** Asleep: lying flat along the bed or couch (feet at the foot end), or where you dropped. */
function sleepingView(v, sim) {
  const s = sim.player.sleep;
  v.action = 'sleep'; v.k = 1; v.weapon = null; v.moving = false; v.lieLen = BODY_LEN;
  const b = s.id && sim.beds ? sim.beds.get(s.id) : null;
  const f = b ? sim.world.furniture.find((q) => q.id === b.furn) : null;
  if (!b || !f) { v.lieTarget = undefined; return; }
  const cx = (b.box[0] + b.box[2]) / 2, cy = (b.box[1] + b.box[3]) / 2;
  // A bed's front is its foot; a couch is lain along its length.
  const dir = b.where === 'bed' ? compassToAngle(f.face) : (b.box[2] - b.box[0] >= b.box[3] - b.box[1] ? 0 : Math.PI / 2);
  v.facing = dir;
  v.x = cx + Math.cos(dir) * (BODY_LEN / 2 - 0.05);
  v.y = cy + Math.sin(dir) * (BODY_LEN / 2 - 0.05);
  v.lift = b.where === 'bed' ? 0.44 : 0.42;
}

/**
 * Fill a view from a zombie.
 * @param {any} v
 * @param {any} z
 * @param {any} sim
 * @param {number} alphaT
 * @param {number} dt
 * @param {number} time renderer clock, for idle sway
 * @returns {void}
 */
export function zombieView(v, z, sim, alphaT, dt, time) {
  const zd = sim.data.files.zombies;
  v.kind = 'zombie';
  v.x = z.prevX + (z.x - z.prevX) * alphaT;
  v.y = z.prevY + (z.y - z.prevY) * alphaT;
  v.facing = lerpAngle(z.prevFacing, z.facing, alphaT);
  v.moving = z.moving; v.mode = z.state === 'chase' ? 'chase' : 'walk';
  v.phase = z.prevPhase + (z.phase - z.prevPhase) * alphaT;
  v.idleTime = 0; v.backwards = false; v.weapon = null; v.dt = dt;
  v.h = viewHeight(v, sim, z, dt);
  v.time = time + z.id * 1.37;
  v.flash = z.flash > 0 ? z.flash / zd.hit.flashSeconds : 0;
  v.actionKind = 'none'; v.k = 0; v.action = 'none';
  switch (z.state) {
    case 'dead': v.action = 'dead'; v.k = Math.min(1, (sim.time - (z.diedAt || 0)) / 0.45); break;
    case 'down':
      if (z.getUp > 0) { v.action = 'getup'; v.k = z.getUp / zd.hit.getUpSeconds; } else { v.action = 'down'; v.k = Math.min(1, z.stateTime / 0.4); }
      break;
    case 'stunned': v.action = 'stagger'; v.k = Math.min(1, z.stateTime / zd.hit.staggerSeconds); break;
    case 'attack':
      v.actionKind = 'zombie';
      if (z.attackPhase === 'windup') { v.action = 'windup'; v.k = Math.min(1, z.attackT / zd.attack.windup); }
      else { v.action = 'strike'; v.k = Math.min(1, z.attackT / zd.attack.strike); }
      break;
    case 'bash': v.action = 'bash'; v.k = (z.bashT || 0) / zd.bash.everySeconds; break;
    case 'feed': v.action = 'feed'; break;
    default: if (z.climb) { v.action = 'climb'; v.k = z.climb.t / zd.bash.climbSeconds; }
  }
  settle(v, sim);
}

/**
 * Keep a drawable per zombie, fading with what the player can see.
 * @param {any} renderer
 * @param {any} sim
 * @param {number} alphaT
 * @param {number} dt
 * @returns {void}
 */
export function syncZombies(renderer, sim, alphaT, dt) {
  const map = renderer.zombieDrawables, fade = sim.data.files.player.sight.fadeSeconds;
  for (const z of sim.zombies) {
    let d = map.get(z.id);
    if (!d) {
      const view = { mem: null };
      d = makeDrawable('zombie', [0, 0, 0, 1, 1, 1.8], (ctx, dd, rc) => drawCharacter(ctx, dd.view, dd.look, rc), { pad: 0, view, look: z.look, vis: 0, zid: z.id });
      map.set(z.id, d);
      renderer.drawables.push(d);
    }
    zombieView(d.view, z, sim, alphaT, dt, renderer.time);
    if (z.state === 'dead' && z.seenByPlayer) d.seenDead = true;
    // A body once seen stays drawn, but only while you are on its floor (Milestone 6B: another floor is never drawn through).
    const want = z.seenByPlayer || (d.seenDead && (z.z || 0) === (sim.player.z || 0)) || renderer.revealAll ? 1 : 0;
    d.vis += (want - d.vis) * Math.min(1, dt / Math.max(0.01, fade) * 2.2);
    if (Math.abs(want - d.vis) < 0.02) d.vis = want;
    placeBody(d, d.view, z.r);
  }
}

/**
 * Sort box and screen rectangle for a character, standing or lying on its back.
 * @param {any} d drawable
 * @param {any} v view
 * @param {number} r body radius
 * @returns {void}
 */
export function placeBody(d, v, r) {
  const lying = v.action === 'dead' || v.action === 'down' || v.action === 'sleep' || (v.action === 'getup' && v.k < 0.6) || (v.action === 'fall');
  const x = v.x, y = v.y, R = d.rect, H = v.h || 0, HP = H * ZP;
  if (lying) {
    // The body lies back along the way it was facing: from the feet to about 1.7 m behind (less curled up).
    const len = v.lieLen || BODY_LEN;
    const bx = x - Math.cos(v.facing) * len, by = y - Math.sin(v.facing) * len;
    // On a bed or couch the sort box sits above the furniture's, so the body is drawn over it.
    const z0 = (v.lift ? 1.05 : 0) + H;
    setBox(d, Math.min(x, bx) - 0.2, Math.min(y, by) - 0.2, z0, Math.max(x, bx) + 0.2, Math.max(y, by) + 0.2, z0 + 0.35);
    const u0 = (Math.min(x, bx) - Math.max(y, by)) * HW, u1 = (Math.max(x, bx) - Math.min(y, by)) * HW;
    const up = (v.lift || 0) * 32 + HP;
    R[0] = u0 - 30; R[2] = u1 + 30; R[1] = (Math.min(x, bx) + Math.min(y, by)) * HH - 24 - up; R[3] = (Math.max(x, bx) + Math.max(y, by)) * HH + 14 - up;
    return;
  }
  const k = r * 0.7;
  setBox(d, x - k, y - k, H, x + k, y + k, H + 1.8);
  const u = (x - y) * HW, vv = (x + y) * HH - HP;
  R[0] = u - 34; R[2] = u + 34; R[1] = vv - 2.4 * ZP - 4; R[3] = vv + 12;
}
