/**
 * Loot (data/loot.json). What a container holds is decided the first time it is searched, from the
 * game seed plus the container's id only, so the order you search in changes nothing. One table per
 * room type; entries are picked by their chance as a weight, quantities are scaled by scarcity
 * (with fair rounding), and the guarantees are added on top at every scarcity.
 */
import { createRng, int, nextFloat, pick } from '../core/random.js';
import { makeItem, itemDef, sameState } from '../entities/items.js';

/**
 * The scarcity multiplier for this run (?loot= or the default).
 * @param {any} sim
 * @returns {number}
 */
export function scarcity(sim) {
  const s = sim.data.files.loot.scarcity;
  return s.levels[sim.opts.loot] ?? s.levels[s.default];
}

/**
 * The loot table a container draws from.
 * @param {any} sim
 * @param {any} c container
 * @returns {string}
 */
export function tableFor(sim, c) {
  const L = sim.data.files.loot;
  if (c.kind === 'body') return L.body.table;
  return L.roomTables[c.roomType] || L.roomTables.outdoors;
}

/** Pick an index by weight. */
function weighted(rng, weights) {
  let total = 0;
  for (const w of weights) total += w;
  let t = nextFloat(rng) * total;
  for (let i = 0; i < weights.length; i++) { t -= weights[i]; if (t < 0) return i; }
  return weights.length - 1;
}

/** Round x up or down so that, on average, it comes out at x. */
function fairRound(rng, x) {
  const f = Math.floor(x);
  return f + (nextFloat(rng) < x - f ? 1 : 0);
}

/**
 * How many game hours food in this container has been ageing since the game began (a powered fridge
 * keeps it five times longer until the power fails). Food ages from the start, not from the first time it is opened.
 * @param {any} sim
 * @param {any} c container
 * @returns {number}
 */
export function hoursSinceStart(sim, c) {
  if (c.kind === 'body') return 0;
  const hours = Math.max(0, (sim.clock.minutes - sim.stats.startMinutes) / 60);
  if (!c.wired) return hours;
  // A fridge with mains kept it five times longer until the power failed, and not since (Milestone 6).
  const u = sim.util, up = u && u.powerOut ? Math.min(hours, Math.max(0, (u.powerAt - sim.stats.startMinutes) / 60)) : hours;
  return up / sim.data.files.illness.fridgeSlow + (hours - up);
}

/** Make one instance of a found item: tools and weapons worn, some things part used. */
function found(sim, rng, id, extra, since = 0) {
  const L = sim.data.files.loot, d = itemDef(sim.data, id);
  const opts = { ...extra };
  const wear = L.wear[d.category] || (d.tags.includes('tool') ? L.wear.tool : null);
  if (wear && opts.cond === undefined) opts.cond = int(rng, wear[0], wear[1]);
  const part = L.partUsed[id];
  if (part && opts.uses === undefined) opts.uses = int(rng, part[0], part[1]);
  // Found food has been sitting a while already (up to foundAge of its keeping time).
  if (d.spoil && opts.age === undefined) opts.age = d.spoil * sim.data.files.illness.foundAge * nextFloat(rng) + since;
  if (d.charge && opts.charge === undefined) opts.charge = Math.round(d.charge * (L.torchCharge[0] + (L.torchCharge[1] - L.torchCharge[0]) * nextFloat(rng)));
  else if (d.charge && extra && extra.charge !== undefined) opts.charge = Math.round(d.charge * extra.charge);
  return makeItem(sim, id, opts);
}

const shareCache = new WeakMap();

/**
 * The buildings a "share" guarantee applies to: those whose id matches, and of those, the first
 * `fraction` (rounded up) of a shuffle made from the seed. So "a can opener in at least half the houses"
 * is true in every game, and which houses it is differs from game to game.
 * @param {any} sim
 * @param {number} gi guarantee index
 * @param {{id:string, fraction:number}} share
 * @returns {Set<string>}
 */
function sharedBuildings(sim, gi, share) {
  let byGuarantee = shareCache.get(sim);
  if (!byGuarantee) shareCache.set(sim, byGuarantee = new Map());
  const key = sim.seedText + ':' + gi;
  let set = byGuarantee.get(key);
  if (set) return set;
  const re = new RegExp(share.id);
  const ids = sim.world.buildings.map((b) => b.id).filter((id) => re.test(id)).sort();
  const rng = createRng(sim.seedText + ':share:' + gi);
  for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(nextFloat(rng) * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  set = new Set(ids.slice(0, Math.ceil(ids.length * share.fraction)));
  byGuarantee.set(key, set);
  return set;
}

/**
 * The guaranteed items for this container (MILESTONE3.md: kitchen water, tins and opener; backpack in
 * the small bedroom; torch and batteries in the laundry, all in the Pryor house, the building the
 * guarantee names). The container that gets each is chosen
 * from the seed among those that match, so it is not always the same cupboard.
 * @param {any} sim
 * @param {any} c
 * @returns {{item:string, qty:number, charge?:number}[]}
 */
export function guaranteesFor(sim, c) {
  const out = [];
  if (!c.roomId) return out;
  for (const [gi, g] of sim.data.files.loot.guarantees.entries()) {
    if (g.building && g.building !== c.buildingId) continue;
    if (g.share && !sharedBuildings(sim, gi, g.share).has(c.buildingId)) continue;
    if (g.room !== c.roomLocal && g.room !== c.roomType) continue;
    const matches = (sim.baseRooms.get(c.roomId) || []).filter((o) => o.furnType === g.in || o.kind === g.in);
    if (!matches.length) continue;
    const rng = createRng(sim.seedText + ':guarantee:' + gi + ':' + c.roomId);
    if (pick(rng, matches).id !== c.id) continue;
    if (g.pick) { for (let i = 0; i < g.qty; i++) out.push({ item: pick(rng, g.pick), qty: 1 }); }
    for (const it of g.items || []) out.push({ ...it });
  }
  return out;
}

/**
 * Decide what a container holds (deterministic; does not change sim.rng).
 * @param {any} sim
 * @param {any} c container
 * @returns {any[]} instances
 */
export function rollLoot(sim, c) {
  const L = sim.data.files.loot;
  const rng = createRng(sim.seedText + ':loot:' + c.id);
  const mult = scarcity(sim);
  const items = [];
  // Bodies hold 0 to 2 small things; everything else 0 to 5 stacks (8 when loot is plentiful).
  const S = L.scarcity;
  const maxRows = c.kind === 'body' ? 2 : S.maxStacks[sim.opts.loot] ?? S.maxStacks[S.default];
  let kg = 0;
  const add = (inst) => {
    const d = itemDef(sim.data, inst.id), w = d.weight * inst.qty;
    if (kg + w > c.capacity + 1e-9) return false;
    // Alike things share a stack, as they would after a search.
    const same = d.stack > 1 && items.find((o) => sameState(o, inst) && o.qty + inst.qty <= d.stack);
    if (same) { same.qty += inst.qty; kg += w; return true; }
    if (items.length >= maxRows) return false;
    items.push(inst); kg += w;
    return true;
  };
  const since = hoursSinceStart(sim, c);
  const sure = guaranteesFor(sim, c);
  for (const g of sure) {
    const opts = g.charge !== undefined ? { charge: g.charge } : { cond: 100 };
    // A guarantee may fix how much of something is in it (the generator comes with an empty tank).
    if (g.uses !== undefined) opts.uses = g.uses;
    for (let i = 0; i < g.qty; i++) add(found(sim, rng, g.item, opts, since));
  }
  let n;
  if (c.kind === 'body') n = weighted(rng, L.body.counts);
  else if (!sure.length && nextFloat(rng) < L.emptyChance) n = 0;
  else n = 1 + weighted(rng, L.countWeights);
  // Guaranteed things come on top of the random ones, up to five in all.
  n = Math.max(0, Math.min(n, maxRows - items.length));
  const table = (L.tables[tableFor(sim, c)] || []).filter((e) => !e.in || e.in.includes(c.kind) || e.in.includes(c.furnType));
  const pool = table.slice();
  // n picks from the table. Scarcity scales how many of each pick there are, so a scarce pick can
  // come to nothing (and a plentiful one to more), and the pick is used up either way.
  for (let k = 0; k < n && pool.length; k++) {
    const e = pool.splice(weighted(rng, pool.map((p) => p.chance)), 1)[0];
    const d = itemDef(sim.data, e.item);
    let qty = fairRound(rng, int(rng, e.qty[0], e.qty[1]) * mult);
    if (c.kind === 'body') qty = Math.min(qty, maxRows - items.length);
    for (let left = qty; left > 0;) {
      const take = Math.min(left, d.stack);
      if (!add(found(sim, rng, e.item, { qty: take }, since))) break;
      left -= take;
    }
  }
  return items;
}
