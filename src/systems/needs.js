/**
 * Needs (MILESTONE4.md): thirst, hunger, tiredness, heat, stress, boredom and pain, each 0 to 100,
 * with stages at 25, 50, 70 and 90 and effects that grow with them (data/needs.json). Sickness is
 * shown the same way but set by illness. Rates are per game hour (60 simulation seconds). A stage
 * reached says so once in the log; reaching a need's last stage drops the game to 1x.
 */
import { dropToNormalSpeed } from '../core/time.js';
import { heatParts, shelter } from './heat.js';
import { loseCondition } from './condition.js';

const NEUTRAL = { speed: 1, staminaRecovery: 1, damage: 1, actions: 1, view: 1, conditionPerHour: 0, stressPerHour: 0, noHealing: false, noSleep: false, heartbeat: false, collapse: false };

/**
 * Start with every need at zero.
 * @param {any} sim
 * @returns {void}
 */
export function initNeeds(sim) {
  const p = sim.player, N = sim.data.files.needs;
  p.needs = {};
  p.needStage = {};
  for (const id of N.order) { p.needs[id] = 0; p.needStage[id] = 0; }
  p.calmT = 0;
  p.lastFightAt = -1e9;
  sim.bus.on('playerHit', (e) => { if (!e.god) addNeed(sim, 'stress', N.stress.hit); p.lastFightAt = sim.time; });
  sim.bus.on('attackStart', () => { p.lastFightAt = sim.time; });
}

/**
 * The stage a value is at with no memory: 0 under 25, then 1 to 4.
 * @param {any} sim
 * @param {number} v
 * @returns {number}
 */
export function stageOf(sim, v) {
  const S = sim.data.files.needs.stages;
  let s = 0;
  while (s < S.length && v >= S[s]) s++;
  return s;
}

/**
 * Change a need, kept between 0 and 100.
 * @param {any} sim
 * @param {string} id
 * @param {number} delta
 * @returns {void}
 */
export function addNeed(sim, id, delta) {
  const p = sim.player;
  if (!p.needs || p.dead) return;
  p.needs[id] = Math.max(0, Math.min(100, p.needs[id] + delta));
}

/**
 * The effects of every need right now, combined: multipliers multiply, per-hour losses add.
 * @param {any} sim
 * @returns {typeof NEUTRAL}
 */
export function needEffects(sim) {
  const p = sim.player, N = sim.data.files.needs;
  const out = { ...NEUTRAL };
  if (!p.needs) return out;
  for (const id of N.order) {
    const e = N.needs[id].effects, v = p.needs[id];
    const merged = {};
    for (const at of Object.keys(e).map(Number).sort((a, b) => a - b)) if (v >= at) Object.assign(merged, e[at]);
    for (const [k, val] of Object.entries(merged)) {
      if (typeof val === 'boolean') out[k] = out[k] || val;
      else if (k === 'conditionPerHour' || k === 'stressPerHour') out[k] += val;
      else out[k] *= val;
    }
  }
  return out;
}

/** Thirst's multiplier from heat and running. */
function thirstRate(sim) {
  const p = sim.player, N = sim.data.files.needs;
  let k = 1;
  for (const [at, m] of N.thirstHeat) if (p.needs.heat >= at) k = m;
  if (p.moving && p.mode === 'run') k = Math.max(k, N.thirstRunning);
  return k;
}

/**
 * Advance every need by one step.
 * @param {any} sim
 * @param {number} dt simulation seconds
 * @returns {void}
 */
export function stepNeeds(sim, dt) {
  const p = sim.player, N = sim.data.files.needs;
  if (!p.needs || p.dead) return;
  const h = dt / 60;
  const asleep = !!p.sleep;
  const slow = asleep ? sim.data.files.sleep.needsRate : 1;
  addNeed(sim, 'thirst', N.needs.thirst.rise * thirstRate(sim) * slow * h);
  addNeed(sim, 'hunger', N.needs.hunger.rise * slow * h);
  if (!asleep) addNeed(sim, 'tiredness', N.needs.tiredness.rise * h);
  else addNeed(sim, 'tiredness', -sim.data.files.sleep.fall[p.sleep.where] * h);
  addNeed(sim, 'heat', heatParts(sim).total * h);
  // Stress: being chased by something you can see, and calm once nothing is in view.
  let seen = false, chased = false;
  for (const z of sim.zombies) {
    if (z.state === 'dead' || !z.seenByPlayer) continue;
    seen = true;
    if (z.state === 'chase') chased = true;
  }
  // Asleep you see nothing coming.
  if (chased && !asleep) addNeed(sim, 'stress', N.stress.chasedPerSecond * dt);
  p.calmT = seen ? 0 : p.calmT + dt;
  // Boredom: indoors with nothing to do. Bored (50+), stress builds 1 an hour, and that part stays
  // while you are bored: calm takes away the stress of being chased or hurt, not of boredom.
  const idle = !p.moving && !p.action && !(p.queue && p.queue.length) && !asleep;
  if (idle && shelter(sim).indoors) addNeed(sim, 'boredom', N.needs.boredom.rise * h);
  const fx = needEffects(sim);
  const fall = (safeIndoors(sim) ? N.stress.fallSafePerSecond : N.stress.fallPerSecond) * dt;
  if (fx.stressPerHour) { p.boredStress = Math.min(100, (p.boredStress || 0) + fx.stressPerHour * h); addNeed(sim, 'stress', fx.stressPerHour * h); }
  else if (p.calmT >= N.stress.calmAfter) p.boredStress = Math.max(0, (p.boredStress || 0) - fall);
  if (p.calmT >= N.stress.calmAfter) p.needs.stress = Math.max(Math.min(p.needs.stress, p.boredStress || 0), p.needs.stress - fall);
  // What the worst needs cost you.
  for (const id of ['thirst', 'hunger', 'heat']) {
    const e = N.needs[id].effects, top = e[90];
    if (top && top.conditionPerHour && p.needs[id] >= 90) loseCondition(sim, -top.conditionPerHour * h, id);
  }
  updateStages(sim);
}

/** Indoors, and every outside door of that building shut. */
function safeIndoors(sim) {
  const p = sim.player, w = sim.world;
  if (!shelter(sim).indoors) return false;
  const tx = Math.floor(p.x), ty = Math.floor(p.y);
  const r = w.levels[p.z].room[ty * w.width + tx];
  const b = r >= 0 ? w.rooms[r].building : -1;
  return !w.doors.some((d) => d.building === b && d.exterior && d.open);
}

/**
 * Work out each need's stage (falling only once clearly below a threshold) and announce rises.
 * @param {any} sim
 * @returns {void}
 */
export function updateStages(sim) {
  const p = sim.player, N = sim.data.files.needs, S = N.stages;
  for (const id of N.order) {
    const v = p.needs[id], was = p.needStage[id];
    let s = stageOf(sim, v);
    // Fall a stage only once clearly under its threshold, so a value hovering there stays quiet.
    if (s < was && v > S[was - 1] - N.hysteresis) s = was;
    if (s === was) continue;
    p.needStage[id] = s;
    sim.bus.emit('needStage', { need: id, stage: s, was });
    if (s > was && s > 0) {
      sim.bus.emit('message', { text: N.needs[id].warn[s - 1], tone: s >= 3 ? 'danger' : 'warn' });
      if (s === S.length) dropToNormalSpeed(sim.clock);
    }
  }
}

/**
 * A need's current stage name, or '' below the first stage.
 * @param {any} sim
 * @param {string} id
 * @returns {string}
 */
export function stageName(sim, id) {
  const s = sim.player.needStage[id];
  return s > 0 ? sim.data.files.needs.needs[id].names[s - 1] : '';
}
