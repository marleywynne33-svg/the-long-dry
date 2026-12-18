/**
 * What the player can see: a 120 degree cone toward the mouse (the way the player faces), 20 m by
 * day and 6 m at night, plus 2 m all round. Zombies outside it are not drawn. When one comes into
 * view at 5x or 20x, time drops back to 1x. Unseen zombies making a sound nearby leave a ripple
 * and a log line naming the direction.
 */
import { playerSightRange } from './torch.js';
import { inCone, sightBetween } from '../ai/senses.js';
import { dropToNormalSpeed } from '../core/time.js';

const COMPASS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];

/**
 * Compass word for a direction in world terms (x east, y south).
 * @param {number} dx
 * @param {number} dy
 * @returns {string}
 */
export function compassWord(dx, dy) {
  const a = Math.atan2(dy, dx);
  const k = ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8;
  return COMPASS[k];
}

/**
 * Can the player see the point (x, y) right now?
 * @param {any} sim
 * @param {number} x
 * @param {number} y
 * @param {number} [z] the floor the point is on (default: yours)
 * @param {number} [stair] the flight it is on, or -1
 * @returns {boolean}
 */
export function playerSees(sim, x, y, z, stair = -1) {
  const p = sim.player, s = sim.data.files.player.sight, w = sim.world;
  const tz = z ?? (p.z || 0), same = tz === (p.z || 0);
  const d = Math.hypot(x - p.x, y - p.y);
  const see = () => sightBetween(w, p.x, p.y, p.z || 0, p.stair ?? -1, x, y, tz, stair);
  if (d <= s.aroundRange) return see() || (same && d <= p.r + 0.6);
  const range = playerSightRange(sim);
  if (!inCone(p.x, p.y, p.facing, (s.fovDeg * Math.PI) / 360, range, x, y)) return false;
  return see();
}

/**
 * Update which zombies the player can see. Drops to 1x when one comes into view.
 * @param {any} sim
 * @returns {void}
 */
export function updateVision(sim) {
  let newly = null;
  for (const z of sim.zombies) {
    if (z.dormant) { z.seenByPlayer = false; continue; }
    const was = z.seenByPlayer;
    z.seenByPlayer = sim.player.dead ? (z.z || 0) === (sim.player.z || 0) : playerSees(sim, z.x, z.y, z.z || 0, z.stair ?? -1);
    if (z.seenByPlayer && !was && z.state !== 'dead') newly = z;
  }
  // Asleep, your eyes are shut: nothing is noticed (the zombies are still drawn).
  if (sim.player.sleep) return;
  if (newly && !sim.player.dead) sim.bus.emit('zombieSeen', { id: newly.id });
  if (newly && sim.clock.speedIndex > 1 && !sim.player.dead) {
    dropToNormalSpeed(sim.clock);
    sim.bus.emit('speedDropped', { reason: 'zombie', id: newly.id });
  }
}

/**
 * An unseen zombie made a sound: a faint ripple where it is, and (now and then) a log line.
 * @param {any} sim
 * @param {any} z
 * @param {string} what 'groan' | 'cry' | 'bash' | 'shuffle'
 * @returns {void}
 */
export function unseenSound(sim, z, what) {
  if (z.seenByPlayer || sim.player.dead) return;
  const nd = sim.data.files.noise.ripple, p = sim.player;
  const dx = z.x - p.x, dy = z.y - p.y;
  if (dx * dx + dy * dy > nd.maxDistance * nd.maxDistance) return;
  sim.ripples.push({ x: z.x, y: z.y, t: sim.time, kind: what });
  if (sim.player.sleep) return;
  if (sim.time - (sim.lastRippleMsg || -1e9) < nd.messageEverySeconds) return;
  sim.lastRippleMsg = sim.time;
  const t = sim.data.files.text.hear;
  const line = (t[what] || t.groan).replace('{dir}', compassWord(dx, dy));
  sim.bus.emit('message', { text: line, tone: 'info' });
}
