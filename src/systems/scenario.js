/**
 * Scenarios (data/scenarios.json): reproducible situations for testing. A scenario can set the
 * time, the player's spot and facing, door states, the weapon in hand, health and stamina, sneaking,
 * god mode, and place zombies exactly (position, facing, state, how alert) or set how many to
 * scatter (optionally within an area).
 */
import { revealAll } from './explore.js';
import { addWound, updatePain } from './wounds.js';
import { startInfection } from './illness.js';
import { startSleep } from './sleep.js';
import { makeItem, itemDef } from '../entities/items.js';
import { setCondition } from './condition.js';
import { updateStages } from './needs.js';
import { syncHands } from './inventory.js';
import { markSearched, putOnFloor } from './containers.js';
import { findFreeSpot } from '../world/collision.js';
import { compassToAngle } from '../world/orient.js';
import { setDoorOpen, bodyInSwing } from '../world/doors.js';
import { addZombie } from './spawn.js';
import { placeWorldItems, giveWeapon } from './items.js';
import { setLevel } from '../world/stairs.js';

/**
 * Move the player to the nearest free spot to (x,y). Returns false if there is nowhere to stand.
 * @param {any} sim
 * @param {number} x
 * @param {number} y
 * @param {number} [z] the floor (default: the one you are on); Milestone 6B
 * @returns {boolean}
 */
export function teleportPlayer(sim, x, y, z) {
  const p = sim.player, lv = z ?? (p.stair >= 0 ? p.z : p.z || 0);
  const spot = findFreeSpot(sim.world, x, y, p.r, lv);
  if (!spot) return false;
  setLevel(p, lv, sim.world.storey || 2.7);
  p.x = p.prevX = spot.x;
  p.y = p.prevY = spot.y;
  sim.bus.emit('teleport', { x: p.x, y: p.y, z: lv });
  return true;
}

/**
 * Open (or close) every door and gate that is not broken, choosing a swing side that is clear.
 * @param {any} sim
 * @param {boolean} open
 * @returns {void}
 */
export function setAllDoors(sim, open) {
  const bodies = [sim.player, ...sim.zombies];
  for (const d of sim.world.doors) {
    if (d.broken) continue;
    if (!open) { setDoorOpen(sim.world, d, false, d.swing); d.anim = 0; continue; }
    const swing = bodyInSwing(sim.world, d, 1, bodies) ? -1 : 1;
    setDoorOpen(sim.world, d, true, swing);
    d.anim = 1;
  }
}

/**
 * Apply a scenario: time, position, facing, doors, weapon, health, stamina, zombies, and (Milestone 3)
 * what the player carries: inventory [{id, qty, slot, charge (0..1), uses, lit}], searched rooms
 * (their containers are searched already) and floor items [{id, at, qty}].
 * Every new game also lays out the world's loose items (the bat and the picket).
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
  if (sc.doors) {
    for (const [name, state] of Object.entries(sc.doors)) {
      for (const d of sim.world.doors) if (d.name === name) { setDoorOpen(sim.world, d, state === 'open', d.swing); d.anim = state === 'open' ? 1 : 0; }
    }
  }
  if (sc.at && !teleportPlayer(sim, sc.at[0], sc.at[1], sc.level || 0)) throw new Error('Scenario "' + id + '" puts the player somewhere with no room to stand.');
  if (sc.face !== undefined) sim.player.facing = sim.player.prevFacing = compassToAngle(sc.face);
  placeWorldItems(sim, sc.weapon || null);
  if (sc.weapon) giveWeapon(sim, sc.weapon);
  for (const s of sc.inventory || []) {
    const d = itemDef(sim.data, s.id);
    const it = makeItem(sim, s.id, { qty: s.qty || 1, uses: s.uses, age: s.age, charge: s.charge !== undefined && d.charge ? Math.round(d.charge * s.charge) : undefined });
    if (s.slot) for (const o of sim.player.inv) if (o.slot === s.slot) delete o.slot;
    if (s.slot) it.slot = s.slot;
    if (s.lit) it.lit = true;
    sim.player.inv.push(it);
  }
  syncHands(sim);
  for (const room of sc.searched || []) for (const c of sim.containers.values()) if (c.roomLocal === room) markSearched(sim, c);
  for (const f of sc.floor || []) putOnFloor(sim, makeItem(sim, f.id, { qty: f.qty || 1 }), f.at[0], f.at[1]);
  if (sc.sneak) sim.player.sneakToggled = true;
  if (sc.revealMap) revealAll(sim);
  if (sc.god) sim.god = true;
  // Wounds (Milestone 4): {part, type, age?, bleedLeft?, bandage?: 'bandage'|'rag', dirty?, clean?, stitched?, splinted?}.
  for (const ws of sc.wounds || []) {
    const w = addWound(sim, ws.part, ws.type, { cause: 'zombies' });
    for (const k of ['age', 'bleedLeft', 'clean', 'stitched', 'splinted', 'strips']) if (ws[k] !== undefined) w[k] = ws[k];
    if (ws.bandage) w.bandage = { kind: ws.bandage, age: ws.dirty ? 13 : 0, dirty: !!ws.dirty };
  }
  for (const [kind, hours] of Object.entries(sc.infections || {})) {
    startInfection(sim, kind);
    sim.player.illness[kind].t = hours;
  }
  if (sc.wounds) updatePain(sim);
  if (sc.health !== undefined) setCondition(sim, sc.health);
  if (sc.blood !== undefined) setCondition(sim, sim.player.condition, sc.blood);
  for (const [id, v] of Object.entries(sc.needs || {})) sim.player.needs[id] = v;
  if (sc.needs) updateStages(sim);
  if (sc.stamina !== undefined) sim.player.stamina = sc.stamina;
  // Start asleep on the nearest bed or couch (Milestone 4).
  if (sc.asleep && sim.beds) {
    let best = null, bd = Infinity;
    for (const b of sim.beds.values()) {
      const d = Math.hypot((b.box[0] + b.box[2]) / 2 - sim.player.x, (b.box[1] + b.box[3]) / 2 - sim.player.y);
      if (d < bd) { bd = d; best = b; }
    }
    if (best) { sim.player.needs.tiredness = Math.max(sim.player.needs.tiredness, sim.data.files.sleep.minTiredness); startSleep(sim, best.id); }
  }
  if (sc.zombies) {
    for (const zs of sc.zombies) {
      const spot = findFreeSpot(sim.world, zs.at[0], zs.at[1], sim.data.files.zombies.radius + 0.02, 0, 3);
      if (!spot) throw new Error('Scenario "' + id + '" puts a zombie somewhere with no room to stand.');
      const z = addZombie(sim, spot.x, spot.y, zs.face !== undefined ? compassToAngle(zs.face) : undefined);
      if (zs.state) z.state = zs.state;
      if (zs.timer !== undefined) z.timer = zs.timer;
      if (zs.detection !== undefined) z.detection = zs.detection;
      if (zs.health !== undefined) z.health = z.maxHealth = zs.health;
      if (zs.state === 'chase') z.lastSeen = { x: sim.player.x, y: sim.player.y, t: 0 };
      if (zs.state === 'dead') { z.health = 0; z.diedAt = sim.time - 5; }
    }
  }
  return { id, ...sc };
}
