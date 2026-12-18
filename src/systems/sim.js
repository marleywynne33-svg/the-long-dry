/**
 * The simulation: world, clock, player, zombies and systems, advanced in fixed steps.
 * Runs identically in the browser and under Node; it never touches the DOM or a canvas.
 * Step order: clock -> player control and attacks -> doors -> E key -> zombies -> crowding ->
 * hits -> health and dragging down -> what the player can see -> tidy up.
 */
import { createRng, seedToU32 } from '../core/random.js';
import { createBus } from '../core/events.js';
import { createClock, advanceClock } from '../core/time.js';
import { buildWorld } from '../world/mapbuild.js';
import { createPlayer } from '../entities/player.js';
import { stepPlayerControl, toggleSneak } from './control.js';
import { stepInteraction } from './interact.js';
import { stepDoors } from '../world/doors.js';
import { initBarriers, stepBarriers } from '../world/barriers.js';
import { buildSightBlockers } from '../ai/senses.js';
import { buildNavGrid } from '../ai/path.js';
import { stepZombies } from '../ai/brain.js';
import { separate } from '../ai/crowd.js';
import { emitNoise, pruneNoises } from './noise.js';
import { updateVision, unseenSound } from './vision.js';
import { spawnZombies } from './spawn.js';
import { townCount } from './spawntown.js';
import { updateTiers } from '../ai/lod.js';
import { stepCombat } from './combat.js';
import { stepBody } from './body.js';
import { attachEventLog } from './eventlog.js';
import { applyScenario } from './scenario.js';
import { placeWorldItems, floorItems } from './items.js';
import { initContainers } from './containers.js';
import { initInventory, loadInfo } from './inventory.js';
import { initCondition, stepRecovery } from './condition.js';
import { initNeeds, stepNeeds } from './needs.js';
import { initIllness, stepIllness, isIll } from './illness.js';
import { initWounds, stepWounds, isBleeding } from './wounds.js';
import { initSleep, stepSleep } from './sleep.js';
import { stepSpoil } from './spoil.js';
import { initExplore, stepExplore } from './explore.js';
import { initWater } from './water.js';
import { bodyModifiers } from './modifiers.js';
import { attachActions, stepActions, cancelActions } from './actions.js';
import { applyCommands } from './commands.js';
import { attachInventoryLog } from './invlog.js';
import { attachBodyLog } from './bodylog.js';
import { attachDeathLog } from './deathlog.js';
import { startThrow, stepThrows } from './throw.js';
import { toggleTorch, stepTorch } from './torch.js';
import { stepSkills, skillBonus, newSkills } from './skills.js';
import { stepTraps } from './traps.js';
import { worldSignature, upperSignature } from '../save/signature.js';
import { followWalkTo } from './walkto.js';
import { attachUtilities, initUtilities, stepUtilities } from './utilities.js';
import { attachPressure, initPressure, stepPressure } from './pressure.js';

export { teleportPlayer, setAllDoors, applyScenario } from './scenario.js';

/**
 * @typedef {Object} SimInput
 * @property {number} moveX
 * @property {number} moveY
 * @property {boolean} run
 * @property {{x:number, y:number}|null} aim
 * @property {boolean} [interactPressed]
 * @property {boolean} [sneakPressed]
 * @property {boolean} [attackPressed]
 * @property {boolean} [shovePressed]
 * @property {boolean} [shoutPressed]
 * @property {any[]} [commands]   from the inventory windows and menus (systems/commands.js)
 * @property {any} [useTarget]     what the mouse points at, for E ({kind, id|index|uid})
 * @property {{x:number, y:number}|null} [throwAt] G let go: throw a lure toward this point
 * @property {boolean} [torchPressed] T
 */

/**
 * An input with nothing pressed.
 * @returns {SimInput}
 */
export function emptyInput() {
  return { moveX: 0, moveY: 0, run: false, aim: null, interactPressed: false, sneakPressed: false, attackPressed: false, shovePressed: false, shoutPressed: false };
}

/**
 * Create a simulation.
 * @param {import('../core/data.js').GameData} data
 * @param {{seed?: string, mapId?: string, scenario?: string|null, zombies?: number|null, loot?: string|null, infection?: string|null, power?: number|null, water?: number|null}} [opts]
 * @returns {any}
 */
export function createSim(data, opts = {}) {
  const seedText = opts.seed || 'carrow-creek';
  const seed = seedToU32(seedText);
  const rng = createRng(seedText);
  const bus = createBus();
  // The map: asked for, else the scenario's, else the old one-house test map (older tests and scenarios use its coordinates).
  const mapId = opts.mapId || (opts.scenario && data.files.scenarios[opts.scenario] && data.files.scenarios[opts.scenario].map) || 'homestead';
  const world = buildWorld(data, mapId, seed, rng);
  initBarriers(world, data.files.walls.barriers);
  world.barrierCfg = data.files.walls.barriers;
  world.barricadeCfg = data.files.barricades;
  // The fixed layout's fingerprint is taken now, before anything is built: what people build later must not change it.
  world.layoutSignature = worldSignature(world);
  world.layoutUpper = upperSignature(world);
  world.sightBlockers = buildSightBlockers(world);
  world.cover = world.props.filter((p) => p.def.cover).map((p) => ({ x: p.x, y: p.y, r: p.collide ? p.collide.circle || 0.3 : 0.3 }));
  world.nav = buildNavGrid(world);
  const clock = createClock(data.files.time);
  const player = createPlayer(world.start.x, world.start.y, world.start.face, data.files.player, data.files.combat);
  const sim = {
    data, seedText, seed, rng, bus, world, clock, player, tick: 0, time: 0, focus: null, scenario: null,
    zombies: [], nextZombieId: 0, nextUid: 0, projectiles: [], noises: [], ripples: [], log: [], pathBudget: 0,
    god: false, death: null, hitPause: 0, skills: newSkills(), removed: [], traps: [], built: [],
    stats: { kills: 0, hitsTaken: 0, startMinutes: clock.minutes, shouts: 0 },
    opts: { seed: seedText, scenario: opts.scenario || null, zombies: opts.zombies ?? null, mapId, loot: opts.loot || null, infection: opts.infection || null, power: opts.power ?? null, water: opts.water ?? null },
  };
  // Everything lying on the ground, as one list (it lives in the floor containers).
  Object.defineProperty(sim, 'items', { get: () => floorItems(sim), enumerable: false });
  initContainers(sim);
  initInventory(sim);
  initCondition(sim);
  initNeeds(sim);
  initIllness(sim);
  initWounds(sim);
  initSleep(sim);
  initWater(sim);
  attachUtilities(sim);
  initUtilities(sim);
  initPressure(sim);
  attachPressure(sim);
  initExplore(sim);
  attachActions(sim);
  attachNoiseSources(sim);
  attachEventLog(sim);
  attachInventoryLog(sim);
  attachBodyLog(sim);
  attachDeathLog(sim);
  if (opts.scenario) sim.scenario = applyScenario(sim, opts.scenario);
  else placeWorldItems(sim, null);
  const sc = sim.scenario;
  if (!sc || !sc.zombies) spawnZombies(sim, opts.zombies ?? (sc && sc.zombieCount !== undefined ? sc.zombieCount : world.districts ? townCount(world) : data.files.zombies.spawn.count), sc && sc.spawnArea);
  else if (opts.zombies !== null && opts.zombies !== undefined) spawnZombies(sim, Math.max(0, opts.zombies - sim.zombies.length));
  sim.stats.startMinutes = clock.minutes;
  updateTiers(sim);
  stepExplore(sim);
  // Where everyone started, so a restart can be checked against the first run.
  sim.startState = sim.zombies.map((z) => [z.x, z.y, z.health, z.state]);
  updateVision(sim);
  return sim;
}

/** Player noises, and unseen zombie sounds near the player, come from bus events. */
function attachNoiseSources(sim) {
  const nr = sim.data.files.noise.radius;
  sim.bus.on('footstep', (e) => {
    if (e.who !== 'player') return;
    // Sneak skill: sneaking is 3% quieter a level.
    // On stairs (Milestone 6B): walk 7 m, run 12 m, sneak 3 m (data/floors.json stairSteps).
    const ss = e.stair && sim.data.files.floors ? sim.data.files.floors.stairSteps : null;
    const r = e.mode === 'run' ? (ss ? ss.run : nr.runStep) : e.mode === 'sneak' ? (ss ? ss.sneak : nr.sneakStep) * (1 - skillBonus(sim, 'sneak', 'noise')) : ss ? ss.walk : nr.walkStep;
    emitNoise(sim, e.x, e.y, r, e.mode + 'Step', null, e.z || 0);
  });
  sim.bus.on('door', (e) => { if (e.action === 'open' || e.action === 'close') emitNoise(sim, e.x, e.y, nr.door, 'door'); });
  const byId = (id) => sim.zombies.find((z) => z.id === id);
  sim.bus.on('zombieGroan', (e) => { const z = byId(e.id); if (z) unseenSound(sim, z, 'groan'); });
  sim.bus.on('zombieCry', (e) => { const z = byId(e.id); if (z) unseenSound(sim, z, 'cry'); });
  sim.bus.on('zombieBash', (e) => { const z = byId(e.id); if (z) unseenSound(sim, z, 'bash'); });
}

/**
 * Shout (Q): a loud noise that draws zombies, with a short cooldown.
 * @param {any} sim
 * @returns {boolean} true if the shout happened
 */
export function shout(sim) {
  const p = sim.player;
  if (p.dead || p.shoutT > 0) return false;
  p.shoutT = sim.data.files.player.shoutCooldown;
  sim.stats.shouts++;
  sim.bus.emit('shout', { x: p.x, y: p.y });
  emitNoise(sim, p.x, p.y, sim.data.files.noise.radius.shout, 'shout');
  return true;
}

/**
 * Advance one fixed step.
 * @param {any} sim
 * @param {SimInput} input
 * @param {number} dt seconds
 * @returns {void}
 */
export function stepSim(sim, input, dt) {
  // Asleep, nothing you press does anything but the commands (Wake up).
  if (sim.player.sleep) input = { ...emptyInput(), commands: input.commands };
  sim.tick++;
  sim.time += dt;
  advanceClock(sim.clock, dt, sim.data.files.time);
  sim.pathBudget = sim.data.files.zombies.path.searchesPerStep;
  const p = sim.player;
  if (p.shoutT > 0) p.shoutT = Math.max(0, p.shoutT - dt);
  if (!p.dead) {
    if (input.sneakPressed) toggleSneak(sim);
    if (input.shoutPressed) shout(sim);
    applyCommands(sim, input.commands);
    if (input.torchPressed) toggleTorch(sim);
    if (input.throwAt) startThrow(sim, input.throwAt);
    // Moving, attacking, shoving or being dragged down stops whatever you were doing.
    if (p.queue.length) {
      const cause = input.moveX || input.moveY ? 'move' : input.attackPressed ? 'attack' : input.shovePressed ? 'shove' : p.down ? 'down' : null;
      if (cause) cancelActions(sim, cause);
    }
  } else if (p.queue.length) cancelActions(sim, 'dead');
  if (p.walkTo) input = followWalkTo(sim, input, dt);
  // What you carry slows you, tires you and can stop you running (MILESTONE3.md load stages).
  p.load = loadInfo(sim);
  p.mods = bodyModifiers(sim);
  stepPlayerControl(sim, input, dt);
  stepDoors(sim.world, dt, sim.data.files.walls.door.swingSeconds);
  stepBarriers(sim.world, dt);
  if (!p.dead) { stepInteraction(sim, input); stepActions(sim, dt); }
  stepThrows(sim, dt);
  stepTorch(sim, dt);
  stepZombies(sim, dt);
  separate(sim);
  stepCombat(sim, input, dt);
  stepBody(sim, dt);
  stepSkills(sim, dt);
  stepTraps(sim);
  updateVision(sim);
  stepNeeds(sim, dt);
  stepWounds(sim, dt);
  stepIllness(sim, dt);
  stepRecovery(sim, dt, isBleeding(sim), isIll(sim));
  stepSleep(sim);
  stepSpoil(sim, dt);
  stepUtilities(sim, dt);
  stepPressure(sim, dt);
  stepExplore(sim);
  pruneNoises(sim);
  if (sim.ripples.length && sim.time - sim.ripples[0].t > sim.data.files.noise.ripple.keepSeconds) sim.ripples.shift();
}
