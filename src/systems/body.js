/**
 * The player's body each step: stamina (running drains it, resting refills it; run dry and you
 * cannot run again until it is back to 20), the low-health warning, and being dragged down when
 * three or more zombies hold on for 1.5 s. Down, you take more damage and cannot attack; F shoves
 * them off and you take 1.5 s to stand.
 */
import { segmentBlocked } from '../world/lineofsight.js';
import { skillBonus } from './skills.js';

/**
 * Zombies touching the player (able to grab: not dead, down, stunned or climbing).
 * @param {any} sim
 * @returns {number}
 */
export function contacts(sim) {
  const p = sim.player, slack = sim.data.files.combat.dragDown.contactSlack;
  let n = 0;
  for (const z of sim.zombies) {
    if (z.state === 'dead' || z.state === 'down' || z.state === 'stunned' || z.climb) continue;
    if (Math.hypot(z.x - p.x, z.y - p.y) <= z.r + p.r + slack && !segmentBlocked(sim.world, z.x, z.y, p.x, p.y, 'move', 0)) n++;
  }
  return n;
}

/**
 * Advance stamina, warnings and dragging down.
 * @param {any} sim
 * @param {number} dt
 * @returns {void}
 */
export function stepBody(sim, dt) {
  const p = sim.player, c = sim.data.files.combat, st = c.stamina, M = sim.data.files.text.messages;
  if (p.flash > 0) p.flash = Math.max(0, p.flash - dt);
  if (p.stagger > 0) p.stagger = Math.max(0, p.stagger - dt);
  if (p.dead) return;
  // Stamina.
  const before = p.stamina;
  if (p.moving && p.mode === 'run') p.stamina -= st.runCostPerSecond * (p.load ? p.load.stamina : 1) * dt;
  else if (!p.action && !p.down) p.stamina += (p.moving ? st.recoverWalking : st.recoverStill) * (p.mods ? p.mods.staminaRecovery : 1) * (1 + skillBonus(sim, 'fitness', 'recover')) * dt;
  p.stamina = Math.max(0, Math.min(p.maxStamina, p.stamina));
  if (!p.winded && p.stamina < st.lockBelow) {
    p.winded = true;
    sim.bus.emit('winded', {});
    sim.bus.emit('message', { text: M.outOfBreath, tone: 'warn' });
  } else if (p.winded && p.stamina >= st.unlockAt) p.winded = false;
  if (before >= st.weakBelow && p.stamina < st.weakBelow && !p.winded) {
    sim.bus.emit('shortOfBreath', {});
    sim.bus.emit('message', { text: M.shortOfBreath, tone: 'warn' });
  }
  // Low health warning, once each time it drops under the line.
  const low = p.health < c.health.lowAt;
  if (low && !p.lowWarned) { p.lowWarned = true; sim.bus.emit('message', { text: M.lowHealth, tone: 'warn' }); }
  if (!low) p.lowWarned = false;
  // Getting back up after shoving them off.
  if (p.down) {
    if (p.standT > 0) {
      p.standT -= dt;
      if (p.standT <= 0) { p.standT = 0; p.down = false; p.grabT = 0; sim.bus.emit('playerUp', { x: p.x, y: p.y }); }
    }
    return;
  }
  // Dragged down by three or more holding on.
  const dd = c.dragDown, n = contacts(sim);
  if (n >= dd.contacts) {
    if (p.grabT === 0) sim.bus.emit('grabbed', { count: n, x: p.x, y: p.y });
    p.grabT += dt;
    if (p.grabT >= dd.seconds) {
      p.down = true;
      p.downAt = sim.time;
      p.action = null;
      p.standT = 0;
      sim.bus.emit('pulledDown', { x: p.x, y: p.y, count: n });
    }
  } else {
    p.grabT = Math.max(0, p.grabT - dt * 2);
  }
}
