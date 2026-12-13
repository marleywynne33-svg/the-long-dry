/**
 * Loose items (Milestone 2: weapons only, no inventory yet). The map lays a cricket bat on the
 * verandah and a fence picket by the woodpile. E picks one up; anything already in hand is put
 * down where you stand. A weapon wears out after a number of hits and breaks.
 */

/**
 * Lay the map's items on the ground. A weapon the scenario puts in the player's hands is left out.
 * @param {any} sim
 * @param {string|null} inHand
 * @returns {void}
 */
export function placeWorldItems(sim, inHand) {
  sim.items.length = 0;
  const map = sim.data.maps[sim.world.mapId] || {};
  for (const it of map.items || []) {
    if (it.type === inHand) continue;
    dropItem(sim, it.type, it.at[0], it.at[1], it.rot || 0, 0);
  }
}

/**
 * Put an item on the ground.
 * @param {any} sim
 * @param {string} type
 * @param {number} x
 * @param {number} y
 * @param {number} rot radians
 * @param {number} hits wear so far
 * @returns {any}
 */
export function dropItem(sim, type, x, y, rot, hits) {
  const item = { id: (sim.nextItemId = (sim.nextItemId || 0) + 1), type, x, y, rot, hits };
  sim.items.push(item);
  return item;
}

/**
 * Put a weapon straight into the player's hands.
 * @param {any} sim
 * @param {string} type
 * @returns {void}
 */
export function giveWeapon(sim, type) {
  if (!sim.data.files.combat.weapons[type]) throw new Error('There is no weapon called "' + type + '".');
  sim.player.weapon = { type, hits: 0 };
}

/**
 * The nearest item within reach that the player is roughly facing, or null.
 * @param {any} sim
 * @returns {any|null}
 */
export function itemInReach(sim) {
  const p = sim.player, reach = sim.data.files.player.reach;
  let best = null, bestScore = Infinity;
  const fx = Math.cos(p.facing), fy = Math.sin(p.facing);
  for (const it of sim.items) {
    const dx = it.x - p.x, dy = it.y - p.y, d = Math.hypot(dx, dy);
    if (d > reach) continue;
    const toward = d > 1e-6 ? (dx * fx + dy * fy) / d : 1;
    const score = d - 0.45 * toward;
    if (score < bestScore) { bestScore = score; best = it; }
  }
  return best;
}

/**
 * Pick an item up, putting down whatever was in hand.
 * @param {any} sim
 * @param {any} item
 * @returns {void}
 */
export function pickUp(sim, item) {
  const p = sim.player, W = sim.data.files.combat.weapons;
  const i = sim.items.indexOf(item);
  if (i < 0) return;
  sim.items.splice(i, 1);
  if (p.weapon) {
    const dropped = dropItem(sim, p.weapon.type, p.x + Math.cos(p.facing + 2.2) * 0.35, p.y + Math.sin(p.facing + 2.2) * 0.35, p.facing, p.weapon.hits);
    sim.bus.emit('itemDropped', { type: dropped.type, name: W[dropped.type].name, x: dropped.x, y: dropped.y });
  }
  p.weapon = { type: item.type, hits: item.hits };
  sim.bus.emit('itemPicked', { type: item.type, name: W[item.type].name, x: item.x, y: item.y });
}

/**
 * How worn the weapon in hand is: 1 new .. 0 about to break; 1 for bare hands.
 * @param {any} sim
 * @returns {number}
 */
export function weaponCondition(sim) {
  const w = sim.player.weapon;
  if (!w) return 1;
  const a = sim.data.files.combat.attacks[sim.data.files.combat.weapons[w.type].attack];
  return a.breaksAfter ? Math.max(0, 1 - w.hits / a.breaksAfter) : 1;
}
