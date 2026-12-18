/**
 * Walking to a place you clicked (Milestone 6: place a structure and the player walks over and starts). p.walkTo = {x, y, sid, spot, t}.
 * Any move key cancels it; it gives up after a while or when it makes no headway; on arriving it checks the spot again (a zombie may be
 * standing on it now) and starts the work.
 */
import { queueAction } from './actions.js';
import { buildBlocked } from './building.js';

const ARRIVE = 1.9, GIVE_UP = 14;

/**
 * Steer toward the place, or finish. Returns the input for this step.
 * @param {any} sim
 * @param {any} input
 * @param {number} dt
 * @returns {any}
 */
export function followWalkTo(sim, input, dt) {
  const p = sim.player, g = p.walkTo, T = sim.data.files.text.inventory.why;
  if (input.moveX || input.moveY || p.dead || p.down || p.sleep || (p.queue && p.queue.length)) { p.walkTo = null; return input; }
  g.t += dt;
  const dx = g.x - p.x, dy = g.y - p.y, d = Math.hypot(dx, dy);
  if (d <= ARRIVE) {
    p.walkTo = null;
    const why = buildBlocked(sim, g.sid, g.spot);
    if (why) sim.bus.emit('message', { text: T[why] || T.gone, tone: 'warn' });
    else queueAction(sim, { kind: 'build', sid: g.sid, spot: g.spot });
    return input;
  }
  // Stuck: no closer to it than a moment ago.
  if (g.t > 1) {
    g.best = g.best === undefined ? d : g.best;
    if (g.t - (g.lastT ?? 1) >= 1.5) { if (d > g.best - 0.15) { p.walkTo = null; sim.bus.emit('message', { text: T.buildSpot, tone: 'warn' }); return input; } g.best = d; g.lastT = g.t; }
  }
  if (g.t > GIVE_UP) { p.walkTo = null; return input; }
  // The direction to go, as the screen-relative move input the control step expects.
  const wx = dx / d, wy = dy / d;
  return { ...input, moveX: (wx - wy) / Math.SQRT2, moveY: (wx + wy) / Math.SQRT2, run: false };
}
