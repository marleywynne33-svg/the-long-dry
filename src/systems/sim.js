/**
 * The simulation: world, clock, player and systems, advanced in fixed steps.
 * Runs identically in the browser and under Node; it never touches the DOM or a canvas.
 */
import { createRng, seedToU32 } from '../core/random.js';
import { createBus } from '../core/events.js';
import { createClock, advanceClock } from '../core/time.js';
import { buildWorld } from '../world/mapbuild.js';
import { createPlayer } from '../entities/player.js';
import { stepPlayerControl, toggleSneak } from './control.js';
import { stepInteraction } from './interact.js';
import { stepDoors, setDoorOpen, bodyInSwing } from '../world/doors.js';
import { findFreeSpot } from '../world/collision.js';
import { compassToAngle } from '../world/orient.js';

/**
 * @typedef {Object} SimInput
 * @property {number} moveX
 * @property {number} moveY
 * @property {boolean} run
 * @property {{x:number, y:number}|null} aim
 * @property {boolean} [interactPressed]
 * @property {boolean} [sneakPressed]
 */

/**
 * An input with nothing pressed.
 * @returns {SimInput}
 */
export function emptyInput() {
  return { moveX: 0, moveY: 0, run: false, aim: null, interactPressed: false, sneakPressed: false };
}

/**
 * Create a simulation.
 * @param {import('../core/data.js').GameData} data
 * @param {{seed?: string, mapId?: string, scenario?: string|null}} [opts]
 * @returns {any}
 */
export function createSim(data, opts = {}) {
  const seedText = opts.seed || 'carrow-creek';
  const seed = seedToU32(seedText);
  const rng = createRng(seedText);
  const bus = createBus();
  const world = buildWorld(data, opts.mapId || 'homestead', seed, rng);
  const clock = createClock(data.files.time);
  const player = createPlayer(world.start.x, world.start.y, world.start.face, data.files.player);
  const sim = { data, seedText, seed, rng, bus, world, clock, player, tick: 0, focus: null, scenario: null };
  if (opts.scenario) sim.scenario = applyScenario(sim, opts.scenario);
  return sim;
}

/**
 * Advance one fixed step.
 * @param {any} sim
 * @param {SimInput} input
 * @param {number} dt seconds
 * @returns {void}
 */
export function stepSim(sim, input, dt) {
  sim.tick++;
  advanceClock(sim.clock, dt, sim.data.files.time);
  if (input.sneakPressed) toggleSneak(sim);
  stepPlayerControl(sim, input, dt);
  stepDoors(sim.world, dt, sim.data.files.walls.door.swingSeconds);
  stepInteraction(sim, input);
}

/**
 * Move the player to the nearest free spot to (x,y). Returns false if there is nowhere to stand.
 * @param {any} sim
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
export function teleportPlayer(sim, x, y) {
  const p = sim.player;
  const spot = findFreeSpot(sim.world, x, y, p.r, p.z);
  if (!spot) return false;
  p.x = p.prevX = spot.x;
  p.y = p.prevY = spot.y;
  sim.bus.emit('teleport', { x: p.x, y: p.y });
  return true;
}

/**
 * Open (or close) every door and gate, choosing a swing side that is clear.
 * @param {any} sim
 * @param {boolean} open
 * @returns {void}
 */
export function setAllDoors(sim, open) {
  const bodies = [sim.player];
  for (const d of sim.world.doors) {
    if (!open) { setDoorOpen(sim.world, d, false, d.swing); d.anim = 0; continue; }
    const swing = bodyInSwing(sim.world, d, 1, bodies) ? -1 : 1;
    setDoorOpen(sim.world, d, true, swing);
    d.anim = 1;
  }
}

/**
 * Apply a scenario from data/scenarios.json: time, position, facing, door states.
 * @param {any} sim
 * @param {string} id
 * @returns {any} the scenario record
 */
export function applyScenario(sim, id) {
  const sc = sim.data.files.scenarios[id];
  if (!sc || id.startsWith('_')) {
    const known = Object.keys(sim.data.files.scenarios).filter((k) => !k.startsWith('_')).join(', ');
    throw new Error('There is no scenario called "' + id + '". Known scenarios: ' + known + '.');
  }
  if (sc.time) {
    const [h, m] = sc.time.split(':').map(Number);
    sim.clock.minutes = h * 60 + m;
  }
  if (sc.openAllDoors) setAllDoors(sim, true);
  if (sc.at && !teleportPlayer(sim, sc.at[0], sc.at[1])) throw new Error('Scenario "' + id + '" puts the player somewhere with no room to stand.');
  if (sc.face !== undefined) sim.player.facing = sim.player.prevFacing = compassToAngle(sc.face);
  return { id, ...sc };
}
