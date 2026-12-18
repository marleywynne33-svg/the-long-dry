/**
 * Skipping time for testing (the debug panel and the scripted week). It is not a shortcut through the rules: it runs the real simulation,
 * step after step with nothing pressed, only without drawing in between, so food ages, fires and fuel burn, the failures come on their
 * days, visitors are sent and whatever is out there carries on. It stops at once if something is about to hurt you.
 */
import { stepSim, emptyInput } from '../systems/sim.js';
import { dayNumber } from '../core/time.js';

const STEPS_PER_MINUTE = 30;

/**
 * Is something close, awake and after the player (or has the player been hurt since)?
 * @param {any} sim
 * @param {number} condition0 the player's condition when the skip began
 * @returns {string|null} a reason to stop, or null
 */
export function dangerNow(sim, condition0) {
  const p = sim.player;
  if (p.dead) return 'dead';
  if (p.condition < condition0 - 3) return 'hurt';
  for (const z of sim.zombies) {
    if (z.dormant || (z.state !== 'chase' && z.state !== 'attack' && z.state !== 'bash')) continue;
    if (Math.hypot(z.x - p.x, z.y - p.y) < 25) return 'zombie';
  }
  return null;
}

/**
 * Run the simulation forward by game minutes with nothing pressed.
 * @param {any} sim
 * @param {number} minutes
 * @param {{stopOnDanger?: boolean|'hurt'}} [opts]
 * @returns {{minutes: number, stopped: string|null}} how many game minutes passed, and why it stopped early (null: it did not)
 */
export function fastForward(sim, minutes, opts = {}) {
  const c0 = sim.player.condition, t0 = sim.clock.minutes, input = emptyInput();
  const total = Math.max(0, Math.round(minutes * STEPS_PER_MINUTE));
  for (let i = 0; i < total; i++) {
    stepSim(sim, input, 1 / 30);
    if (opts.stopOnDanger !== false && i % 15 === 0) {
      // 'hurt' stops only for being hurt or dying (a night spent behind planks, with them being hit, is the point of a night).
      const why = dangerNow(sim, c0);
      if (why && (opts.stopOnDanger !== 'hurt' || why === 'hurt' || why === 'dead')) return { minutes: sim.clock.minutes - t0, stopped: why };
    }
    if (sim.player.dead) return { minutes: sim.clock.minutes - t0, stopped: 'dead' };
  }
  return { minutes: sim.clock.minutes - t0, stopped: null };
}

/**
 * Game minutes from now to a clock time on a later day.
 * @param {any} sim
 * @param {number} day day number (1 is the first)
 * @param {number} hour clock hour
 * @returns {number} 0 if that time has passed
 */
export function minutesUntil(sim, day, hour) {
  return Math.max(0, (day - 1) * 1440 + hour * 60 - sim.clock.minutes);
}

/**
 * Skip in the browser without freezing it: the game is held paused, and a slice of the skip is run each turn of the event loop.
 * @param {any} game the Game (setPaused, sim)
 * @param {number} minutes
 * @param {(r: {minutes:number, stopped:string|null}) => void} [onDone]
 * @returns {void}
 */
export function skipInSlices(game, minutes, onDone) {
  const sim = game.sim, c0 = sim.player.condition;
  const wasPaused = game.paused;
  game.setPaused(true);
  let left = minutes, done = 0;
  const finish = (why) => { if (!wasPaused) game.setPaused(false); if (onDone) onDone({ minutes: done, stopped: why }); };
  const slice = () => {
    try {
      const take = Math.min(left, 20), r = fastForward(sim, take);
      done += r.minutes; left -= take;
      const why = r.stopped || dangerNow(sim, c0);
      if (why || left <= 0 || sim.player.dead) { finish(why); return; }
    } catch (e) {
      // Whatever went wrong, the game is not left held: it carries on and the error goes where errors go.
      finish('error'); throw e;
    }
    setTimeout(slice, 0);
  };
  setTimeout(slice, 0);
}

/** The day the clock shows. */
export function today(sim) { return dayNumber(sim.clock); }
