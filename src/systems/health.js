/**
 * Being hurt and dying. Since Milestone 4 a zombie's hit makes a wound (systems/wounds.js) and
 * damage comes off condition (systems/condition.js); player.health is the lower of condition and
 * blood. Every hit is counted and announced here, so the log, the stress and the wince agree.
 */
import { dropToNormalSpeed } from '../core/time.js';
import { loseCondition } from './condition.js';

/**
 * The player is struck: the flash, the stagger, the count, and the playerHit event (stress, the
 * wince, cancelled actions all follow from it). info.damage is the condition the hit will cost,
 * 0 when clothing stopped it; info.god marks a hit that does nothing.
 * @param {any} sim
 * @param {any} by the zombie, or null
 * @param {{damage?:number, blocked?:boolean, part?:string, type?:string, god?:boolean}} [info]
 * @returns {void}
 */
export function strikePlayer(sim, by, info = {}) {
  const p = sim.player, H = sim.data.files.combat.health;
  if (p.dead) return;
  if (info.god) { sim.bus.emit('playerHit', { damage: 0, by: by ? by.id : -1, x: p.x, y: p.y, god: true }); return; }
  const dmg = info.damage || 0;
  p.hitsTaken++;
  p.lastHurtBy = by ? by.id : -1;
  p.flash = H.flashSeconds;
  p.stagger = H.staggerSeconds;
  sim.stats.hitsTaken++;
  sim.bus.emit('playerHit', { damage: dmg, by: by ? by.id : -1, x: p.x, y: p.y, health: Math.max(0, Math.min(p.condition - dmg, p.blood)), blocked: !!info.blocked, part: info.part || null, type: info.type || null });
}

/**
 * Hurt the player by a plain amount of condition (no wound: the debug panel, tests, falls).
 * Being dragged down multiplies the damage. Returns the damage taken.
 * @param {any} sim
 * @param {number} amount
 * @param {any} by the zombie, or null
 * @returns {number}
 */
export function hurtPlayer(sim, amount, by) {
  const p = sim.player, c = sim.data.files.combat;
  if (p.dead || amount <= 0) return 0;
  if (sim.god) { strikePlayer(sim, by, { god: true }); return 0; }
  const dmg = Math.round(amount * (p.down ? c.dragDown.damageMultiplier : 1));
  strikePlayer(sim, by, { damage: dmg });
  loseCondition(sim, dmg, 'zombies', by);
  return dmg;
}

/**
 * The player dies. Later systems (death animation, feeding, death screen) read p.dead and
 * sim.death.
 * @param {any} sim
 * @param {any} by
 * @returns {void}
 */
export function killPlayer(sim, by) {
  const p = sim.player;
  if (p.dead) return;
  p.dead = true;
  p.deadAt = sim.time;
  // How many were on the player at the end, for the death screen's one-line cause.
  let near = 0;
  for (const z of sim.zombies) if (z.state !== 'dead' && z.state !== 'down' && Math.hypot(z.x - p.x, z.y - p.y) <= 1.6) near++;
  sim.death = { t: sim.time, minutes: sim.clock.minutes, by: by ? by.id : -1, x: p.x, y: p.y, down: !!p.down, attackers: near };
  dropToNormalSpeed(sim.clock);
  sim.bus.emit('playerDied', sim.death);
}
