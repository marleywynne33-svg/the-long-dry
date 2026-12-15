/**
 * Skills (Milestone 6, data/skills.json). Experience is kept per skill; the level is worked out from it
 * (level n costs 100 x n more than level n-1, so the totals are 100, 300, 600, 1000...). What a level gives
 * is read through the helpers below, so every system asks here and never repeats the numbers.
 *
 * sim.skills = { xp: {id: points}, boost: {id: lastLevel}, track: {...counters for what earns XP over time} }
 * boost is set by finishing a handbook: XP in that skill counts double until the level passes the book's range.
 */

/**
 * A new, empty skills record.
 * @returns {{xp: Object<string, number>, boost: Object<string, number>, track: any}}
 */
export function newSkills() {
  return { xp: {}, boost: {}, track: { sneak: {}, run: 0, heavy: 0, sneakSecs: 0 } };
}

/**
 * Make sure sim.skills exists and has every part (an older save or a test sim may lack some).
 * @param {any} sim
 * @returns {any} sim.skills
 */
export function skillsOf(sim) {
  const s = sim.skills || (sim.skills = newSkills());
  if (!s.xp) s.xp = {};
  if (!s.boost) s.boost = {};
  if (!s.track) s.track = { sneak: {}, run: 0, heavy: 0, sneakSecs: 0 };
  return s;
}

/**
 * Total experience needed to reach a level.
 * @param {any} cfg data/skills.json
 * @param {number} level
 * @returns {number}
 */
export function xpForLevel(cfg, level) {
  return (cfg.xpPerLevel * level * (level + 1)) / 2;
}

/**
 * The level that some experience makes.
 * @param {any} cfg
 * @param {number} xp
 * @returns {number}
 */
export function levelForXp(cfg, xp) {
  let l = 0;
  while (l < cfg.maxLevel && xp + 1e-9 >= xpForLevel(cfg, l + 1)) l++;
  return l;
}

/**
 * The level of a skill now.
 * @param {any} sim
 * @param {string} id
 * @returns {number}
 */
export function skillLevel(sim, id) {
  return levelForXp(sim.data.files.skills, skillsOf(sim).xp[id] || 0);
}

/**
 * What one level of a skill gives, times the level: for example skillBonus(sim, 'carpentry', 'speed') is 0.05 x level.
 * @param {any} sim
 * @param {string} id
 * @param {string} key
 * @returns {number}
 */
export function skillBonus(sim, id, key) {
  const per = sim.data.files.skills.perLevel[id];
  return per && per[key] ? per[key] * skillLevel(sim, id) : 0;
}

/**
 * Is a handbook doubling this skill's XP now?
 * @param {any} sim
 * @param {string} id
 * @returns {boolean}
 */
export function boosted(sim, id) {
  const b = skillsOf(sim).boost[id];
  return b !== undefined && skillLevel(sim, id) <= b;
}

/**
 * Give experience. Returns the points actually added (a handbook doubles them). A new level logs a quiet line.
 * @param {any} sim
 * @param {string} id
 * @param {number} amount
 * @returns {number}
 */
export function addXp(sim, id, amount) {
  const cfg = sim.data.files.skills;
  if (!(amount > 0) || !cfg.list.some((s) => s.id === id && s.inUse)) return 0;
  const sk = skillsOf(sim);
  const mult = boosted(sim, id) ? cfg.reading.xpMultiplier : 1;
  const before = levelForXp(cfg, sk.xp[id] || 0);
  const gain = amount * mult;
  sk.xp[id] = Math.round(((sk.xp[id] || 0) + gain) * 1000) / 1000;
  const after = levelForXp(cfg, sk.xp[id]);
  if (after > before) {
    const name = cfg.list.find((s) => s.id === id).name;
    sim.bus.emit('skillUp', { id, level: after, name });
    sim.bus.emit('message', { text: sim.data.files.text.skills.levelUp.replace('{skill}', name).replace('{level}', String(after)), tone: 'info' });
  }
  return gain;
}

/**
 * Set a skill straight to a level (debug and tests): its XP becomes exactly the total for that level.
 * @param {any} sim
 * @param {string} id
 * @param {number} level
 * @returns {void}
 */
export function setSkillLevel(sim, id, level) {
  const cfg = sim.data.files.skills;
  skillsOf(sim).xp[id] = xpForLevel(cfg, Math.max(0, Math.min(cfg.maxLevel, level)));
}

/**
 * Which skill a held weapon trains: blade for knives and axes, blunt for the rest; punches train neither.
 * @param {any} sim
 * @param {string} kind the attack kind (bat, axe, knife, punch...)
 * @returns {string|null}
 */
export function weaponSkill(sim, kind) {
  const w = sim.data.files.combat.attacks[kind];
  if (!w || !w.skill) return null;
  return w.skill;
}

/**
 * The changes in how quickly work is done and how tough built things are, from Carpentry.
 * @param {any} sim
 * @returns {{time: number, hp: number}} multipliers
 */
export function carpentryMods(sim) {
  return { time: Math.max(0.2, 1 - skillBonus(sim, 'carpentry', 'speed')), hp: 1 + skillBonus(sim, 'carpentry', 'hp') };
}

/**
 * Step the skills that earn from time spent: sneaking unseen near a zombie, running, walking heavy.
 * @param {any} sim
 * @param {number} dt
 * @returns {void}
 */
export function stepSkills(sim, dt) {
  const p = sim.player;
  if (p.dead || p.sleep) return;
  const X = sim.data.files.skills.xp, tr = skillsOf(sim).track;
  if (p.moving && p.mode === 'run') {
    tr.run += dt;
    while (tr.run + 1e-6 >= X.fitness.everySeconds) { tr.run -= X.fitness.everySeconds; addXp(sim, 'fitness', X.fitness.xp); }
  }
  if (p.moving && p.mode !== 'run' && p.load && p.load.ratio > X.strength.overFraction) {
    tr.heavy += dt;
    while (tr.heavy + 1e-6 >= X.strength.everySeconds) { tr.heavy -= X.strength.everySeconds; addXp(sim, 'strength', X.strength.xp); }
  }
  if (p.mode === 'sneak') {
    // One point a second while a zombie within range has not seen you, at most 60 from any one zombie.
    let near = null, best = X.sneak.radius;
    for (const z of sim.zombies) {
      if (z.state === 'dead' || z.state === 'down' || z.dormant) continue;
      const d = Math.hypot(z.x - p.x, z.y - p.y);
      if (d <= best && !z.seesPlayer && z.state !== 'chase' && z.state !== 'attack' && (tr.sneak[z.id] || 0) < X.sneak.perZombieCap) { best = d; near = z; }
    }
    if (near) {
      tr.sneakSecs += dt;
      while (tr.sneakSecs + 1e-6 >= 1 / X.sneak.perSecond) {
        tr.sneakSecs -= 1 / X.sneak.perSecond;
        tr.sneak[near.id] = (tr.sneak[near.id] || 0) + 1;
        addXp(sim, 'sneak', 1);
      }
    }
  }
}
