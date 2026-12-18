/**
 * Player attacks (data/combat.json): left click swings the weapon in hand (or punches) toward the
 * mouse; F stomps a downed zombie just in front, or shoves; while dragged down, F shoves them all
 * off. Each attack has a wind-up, a short active strike (0.1 s) when hits land, and a recovery.
 * If it costs more stamina than you have it still happens, 1.5 times slower. Hits stagger (0.5 s)
 * or knock down (2.5-4 s), push back (never through walls), and 10% are head hits for double.
 */
import { wearWeapon as wearHeld } from './items.js';
import { heightGap } from '../world/stairs.js';
import { range, chance } from '../core/random.js';
import { angleDelta } from './control.js';
import { segmentBlocked } from '../world/lineofsight.js';
import { emitNoise } from './noise.js';
import { setState } from '../ai/brain.js';
import { stopNavigating } from '../ai/navigate.js';
import { addXp, skillBonus } from './skills.js';

/**
 * Begin an attack of the given kind (bat, picket, punch, shove, stomp).
 * @param {any} sim
 * @param {string} kind
 * @param {number} facing direction of the attack
 * @returns {boolean} false if it could not start
 */
export function startAttack(sim, kind, facing) {
  const p = sim.player, c = sim.data.files.combat, a = c.attacks[kind];
  if (!a || p.dead || p.action) return false;
  // A heavy load makes every swing cost more (MILESTONE3.md load stages).
  const cost = a.stamina * (p.load ? p.load.stamina : 1) * (a.skill ? 1 - skillBonus(sim, a.skill, 'stamina') : 1);
  const short = p.stamina < cost;
  const weak = p.stamina < c.stamina.weakBelow;
  const k = short ? c.stamina.overdraftTime : 1;
  p.stamina = Math.max(0, p.stamina - cost);
  p.facing = p.prevFacing = facing;
  p.action = { kind, t: 0, windup: a.windup * k, active: c.activeSeconds * k, recover: a.recover * k, hit: [], landed: 0, slow: short, weak };
  sim.bus.emit('attackStart', { kind, x: p.x, y: p.y, slow: short });
  return true;
}

/**
 * What F does right now: 'shoveOff' when down, 'stomp' over a downed zombie in front, else 'shove'.
 * @param {any} sim
 * @returns {string}
 */
export function fKind(sim) {
  const p = sim.player, st = sim.data.files.combat.attacks.stomp;
  if (p.down) return 'shoveOff';
  for (const z of sim.zombies) {
    if (z.state !== 'down') continue;
    const d = Math.hypot(z.x - p.x, z.y - p.y);
    if (d - z.r > st.reach) continue;
    if (Math.abs(angleDelta(p.facing, Math.atan2(z.y - p.y, z.x - p.x))) <= (st.arc * Math.PI) / 360) return 'stomp';
  }
  return 'shove';
}

/**
 * Handle attack input and advance the attack under way.
 * @param {any} sim
 * @param {any} input
 * @param {number} dt
 * @returns {void}
 */
export function stepCombat(sim, input, dt) {
  const p = sim.player, c = sim.data.files.combat;
  if (p.dead) { p.action = null; return; }
  if (!p.action) {
    if (input.shovePressed) {
      const k = fKind(sim);
      if (k === 'shoveOff') shoveOff(sim);
      else if (!p.down) startAttack(sim, k, p.facing);
    } else if (input.attackPressed && !p.down) {
      const kind = p.weapon ? c.weapons[p.weapon.type].attack : 'punch';
      const aim = input.aim;
      const f = aim && Math.hypot(aim.x - p.x, aim.y - p.y) > 0.15 ? Math.atan2(aim.y - p.y, aim.x - p.x) : p.facing;
      startAttack(sim, kind, f);
    }
  }
  const act = p.action;
  if (!act) return;
  act.t += dt;
  const a = c.attacks[act.kind];
  if (act.t >= act.windup && act.t < act.windup + act.active + dt) {
    if (!act.struck) { act.struck = true; sim.bus.emit('strike', { kind: act.kind, x: p.x, y: p.y }); }
    resolveHits(sim, act, a);
  }
  if (act.t >= act.windup + act.active && !act.done) {
    act.done = true;
    if (!act.landed && act.kind !== 'stomp') sim.bus.emit('swingMiss', { kind: act.kind, x: p.x, y: p.y });
  }
  if (act.t >= act.windup + act.active + act.recover) p.action = null;
}

/** Zombies the attack can reach this step, nearest first, up to its target count. */
function resolveHits(sim, act, a) {
  const p = sim.player;
  if (act.landed >= a.targets) return;
  const half = (a.arc * Math.PI) / 360;
  const cands = [];
  for (const z of sim.zombies) {
    if (z.state === 'dead' || act.hit.includes(z.id)) continue;
    if ((act.kind === 'stomp') !== (z.state === 'down')) continue;
    const dx = z.x - p.x, dy = z.y - p.y, d = Math.hypot(dx, dy);
    if (d - z.r > a.reach) continue;
    // Not someone on the other floor, nor far above or below you on the stairs.
    if (heightGap(p, z, sim.world.storey || 2.7) > 1) continue;
    if (d > 0.05 && Math.abs(angleDelta(p.facing, Math.atan2(dy, dx))) > half) continue;
    if (!z.climb && segmentBlocked(sim.world, p.x, p.y, z.x, z.y, 'move', p.z || 0)) continue;
    cands.push([d, z]);
  }
  cands.sort((m, n) => m[0] - n[0]);
  for (const [, z] of cands) {
    if (act.landed >= a.targets) break;
    act.hit.push(z.id);
    act.landed++;
    hitZombie(sim, z, act.kind, a);
  }
}

/**
 * One blow lands on a zombie: damage, flash, knockback, stagger or knockdown, wear on the weapon.
 * @param {any} sim
 * @param {any} z
 * @param {string} kind attack kind
 * @param {any} a its data
 * @returns {void}
 */
export function hitZombie(sim, z, kind, a) {
  const p = sim.player, c = sim.data.files.combat, zd = sim.data.files.zombies;
  const head = a.damage[1] > 0 && kind !== 'stomp' && kind !== 'shove' && chance(sim.rng, c.headHitChance);
  let dmg = a.damage[1] > 0 ? range(sim.rng, a.damage[0], a.damage[1]) : 0;
  if (head) dmg *= c.headHitMultiplier;
  // Tired blows are weak: judged on the stamina you had when you swung.
  const weak = p.action ? p.action.weak : p.stamina < c.stamina.weakBelow;
  if (weak) dmg *= c.stamina.weakDamage;
  // Hunger, stress and hurt arms weaken your blows (player.mods).
  if (sim.player.mods) dmg *= sim.player.mods.damage;
  // Blunt and Blade: 4% more damage a level, and 5 experience for every blow that lands.
  if (a.skill) { dmg *= 1 + skillBonus(sim, a.skill, 'damage'); addXp(sim, a.skill, sim.data.files.skills.xp.hit); }
  dmg = Math.round(dmg);
  const dx = z.x - p.x, dy = z.y - p.y, d = Math.hypot(dx, dy) || 1;
  z.health -= dmg;
  z.flash = zd.hit.flashSeconds;
  z.detection = 1;
  z.lastSeen = { x: p.x, y: p.y, t: sim.time };
  if (z.state === 'attack') { z.attackPhase = null; z.cooldown = zd.attack.cooldown; }
  const ks = c.knockSeconds;
  if (a.knockback > 0) z.knock = { x: (dx / d) * a.knockback, y: (dy / d) * a.knockback, t: ks, left: ks };
  sim.bus.emit('hit', { kind, impact: a.impact, damage: dmg, head, x: z.x, y: z.y, id: z.id, dx: dx / d, dy: dy / d });
  if (a.noise) emitNoise(sim, z.x, z.y, sim.data.files.noise.radius.meleeHit, 'meleeHit');
  wearWeapon(sim, kind);
  if (z.health <= 0) { killZombie(sim, z); return; }
  stopNavigating(z);
  z.climb = null; z.climbing = false;
  if (z.state !== 'down' && a.knockdown > 0 && chance(sim.rng, a.knockdown)) {
    setState(z, 'down');
    z.timer = range(sim.rng, zd.hit.knockdownSeconds[0], zd.hit.knockdownSeconds[1]);
    z.getUp = 0;
    sim.bus.emit('zombieDown', { id: z.id, x: z.x, y: z.y });
  } else if (z.state !== 'down') {
    setState(z, 'stunned');
    z.timer = zd.hit.staggerSeconds;
  }
}

function wearWeapon(sim, kind) {
  const p = sim.player, c = sim.data.files.combat;
  if (!p.weapon || c.weapons[p.weapon.type].attack !== kind) return;
  wearHeld(sim);
}

/**
 * A zombie's health has run out. `quiet` (the debug panel) leaves it out of the kill count and record.
 * @param {any} sim
 * @param {any} z
 * @param {boolean} [quiet]
 * @returns {void}
 */
export function killZombie(sim, z, quiet = false) {
  setState(z, 'dead');
  z.health = 0;
  z.climb = null; z.climbing = false; z.bash = null;
  z.vx = z.vy = 0;
  z.diedAt = sim.time;
  if (quiet) return;
  sim.stats.kills++;
  sim.bus.emit('zombieKilled', { id: z.id, x: z.x, y: z.y });
}

/**
 * While dragged down: F shoves every zombie in contact away, then the player takes standSeconds
 * to get up.
 * @param {any} sim
 * @returns {void}
 */
export function shoveOff(sim) {
  const p = sim.player, c = sim.data.files.combat, a = c.attacks.shove;
  if (!p.down || p.standT > 0) return;
  p.stamina = Math.max(0, p.stamina - a.stamina * (p.load ? p.load.stamina : 1));
  for (const z of sim.zombies) {
    if (z.state === 'dead' || z.state === 'down') continue;
    if (Math.hypot(z.x - p.x, z.y - p.y) - z.r > a.reach + 0.3) continue;
    hitZombie(sim, z, 'shove', a);
  }
  p.standT = c.dragDown.standSeconds;
  p.grabT = 0;
  sim.bus.emit('shoveOff', { x: p.x, y: p.y });
  sim.bus.emit('message', { text: sim.data.files.text.messages.shovedOff, tone: 'info' });
}
