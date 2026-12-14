/**
 * Being hurt and dying. Since Milestone 4 damage comes off condition (systems/condition.js);
 * player.health is the lower of condition and blood. Damage is taken here so every hit is
 * counted, logged and announced in one place.
 */
import { dropToNormalSpeed } from '../core/time.js';
import { loseCondition } from './condition.js';

/**
 * Hurt the player. Being dragged down multiplies the damage. Returns the damage taken.
 * @param {any} sim
 * @param {number} amount
 * @param {any} by the zombie, or null
 * @returns {number}
 */
export function hurtPlayer(sim, amount, by) {
  const p = sim.player, c = sim.data.files.combat;
  if (p.dead || amount <= 0) return 0;
  if (sim.god) { sim.bus.emit('playerHit', { damage: 0, by: by ? by.id : -1, x: p.x, y: p.y, god: true }); return 0; }
  const dmg = Math.round(amount * (p.down ? c.dragDown.damageMultiplier : 1));
  p.hitsTaken++;
  p.lastHurtBy = by ? by.id : -1;
  p.flash = sim.data.files.combat.health.flashSeconds;
  p.stagger = sim.data.files.combat.health.staggerSeconds;
  sim.stats.hitsTaken++;
  sim.bus.emit('playerHit', { damage: dmg, by: by ? by.id : -1, x: p.x, y: p.y, health: Math.max(0, Math.min(p.condition - dmg, p.blood)) });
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
