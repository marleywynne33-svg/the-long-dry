/**
 * Items (data/items.json): the catalogue, and item instances. An instance is one stack in one place:
 *   { uid, id, qty, cond, uses, open?, charge?, slot?, x?, y?, rot? }
 * type is the combat weapon (bat, axe...) for weapons. cond is 0..100 (weapons and tools wear), uses counts serves or charges left, open marks an opened
 * tin, charge is torch seconds left, slot says where the player wears or holds it, and x/y/rot place
 * it on the floor. Only stacks in exactly the same state merge. Pure data, no DOM.
 */

const INDEX = new WeakMap();

/**
 * The catalogue as a Map from id to definition (built once per data object).
 * @param {any} data game data (data.files.items)
 * @returns {Map<string, any>}
 */
export function itemIndex(data) {
  let m = INDEX.get(data);
  if (!m) {
    m = new Map();
    for (const d of data.files.items.items) m.set(d.id, d);
    INDEX.set(data, m);
  }
  return m;
}

/**
 * One item's definition; throws for an unknown id so typos fail loudly.
 * @param {any} data
 * @param {string} id
 * @returns {any}
 */
export function itemDef(data, id) {
  const d = itemIndex(data).get(id);
  if (!d) throw new Error('There is no item called "' + id + '".');
  return d;
}

/**
 * Make a new instance. opts may set qty, cond, uses, charge or open.
 * @param {any} sim anything with data and a nextUid counter
 * @param {string} id
 * @param {{qty?:number, cond?:number, uses?:number, charge?:number, open?:boolean, age?:number}} [opts]
 * @returns {any}
 */
export function makeItem(sim, id, opts = {}) {
  const d = itemDef(sim.data, id);
  sim.nextUid = (sim.nextUid || 0) + 1;
  const it = { uid: sim.nextUid, id, qty: Math.max(1, Math.min(d.stack, opts.qty || 1)), cond: opts.cond ?? d.condition, uses: opts.uses ?? d.uses };
  if (d.weapon) it.type = d.weapon;
  if (d.charge) it.charge = opts.charge ?? d.charge;
  if (d.spoil) it.age = opts.age ?? 0;
  if (opts.open) it.open = true;
  return it;
}

/**
 * Weight of one of these in kg: drinks and part-used things get lighter as uses go.
 * @param {any} d definition
 * @param {any} it instance
 * @returns {number}
 */
export function unitWeight(d, it) {
  const shell = d.shell ?? (d.category === 'food' ? 0 : undefined);
  if (shell === undefined || d.uses <= 1) return d.weight;
  return shell + ((d.weight - shell) * Math.max(0, it.uses)) / d.uses;
}

/**
 * Weight of the whole stack in kg.
 * @param {any} data
 * @param {any} it
 * @returns {number}
 */
export function stackWeight(data, it) {
  return unitWeight(itemDef(data, it.id), it) * it.qty;
}

/**
 * Total weight of a list of stacks, in kg.
 * @param {any} data
 * @param {any[]} list
 * @returns {number}
 */
export function listWeight(data, list) {
  let w = 0;
  for (const it of list) w += stackWeight(data, it);
  return w;
}

/**
 * True when two stacks are the same thing in the same state (so they could share a slot).
 * @param {any} a
 * @param {any} b
 * @returns {boolean}
 */
export function sameState(a, b) {
  return a.id === b.id && a.cond === b.cond && a.uses === b.uses && !!a.open === !!b.open && a.charge === b.charge && !a.slot && !b.slot;
}

/**
 * Put a stack into a list, topping up matching stacks first (up to the stack limit). The instance
 * itself is kept when anything is left over, so its uid survives the move.
 * @param {any} data
 * @param {any[]} list
 * @param {any} it
 * @returns {any[]} the stacks that received items
 */
export function addToList(data, list, it) {
  const d = itemDef(data, it.id), got = [];
  delete it.x; delete it.y; delete it.rot;
  if (d.stack > 1 && !it.slot) {
    for (const s of list) {
      if (it.qty <= 0) break;
      if (s === it || !sameState(s, it) || s.qty >= d.stack) continue;
      const n = Math.min(d.stack - s.qty, it.qty);
      s.qty += n; it.qty -= n;
      // Merged food takes the older age, so nothing ever gets fresher by stacking.
      if (it.age !== undefined) s.age = Math.max(s.age || 0, it.age);
      got.push(s);
    }
  }
  if (it.qty > 0) { list.push(it); got.push(it); }
  return got;
}

/**
 * Take qty from a stack in a list. The whole stack keeps its uid; a part comes away as a new
 * instance (so nothing is ever copied: the counts always add up).
 * @param {any} sim
 * @param {any[]} list
 * @param {number} uid
 * @param {number} [qty] default: the whole stack
 * @returns {any|null} the instance taken, or null if it is not there
 */
export function takeFromList(sim, list, uid, qty) {
  const i = list.findIndex((s) => s.uid === uid);
  if (i < 0) return null;
  const s = list[i];
  const n = qty === undefined ? s.qty : Math.max(0, Math.min(s.qty, Math.floor(qty)));
  if (n <= 0) return null;
  if (n === s.qty) { list.splice(i, 1); return s; }
  s.qty -= n;
  sim.nextUid = (sim.nextUid || 0) + 1;
  const part = { ...s, uid: sim.nextUid, qty: n };
  delete part.slot;
  return part;
}

/**
 * A short word for the item's state, for lists and tooltips (reference 09: Sealed, Full, 62%, Worn: back).
 * @param {any} data
 * @param {any} it
 * @param {any} words data/text.json inventory.state
 * @returns {string}
 */
export function stateWord(data, it, words) {
  const d = itemDef(data, it.id);
  if (it.slot) return words.slots[it.slot] || it.slot;
  if (d.charge) return Math.round((100 * (it.charge || 0)) / d.charge) + '%';
  if (d.spoil && words.fresh) {
    let f = (it.age || 0) / d.spoil;
    if (it.openAge !== undefined && d.spoilOpened) f = Math.max(f, it.openAge / d.spoilOpened);
    if (f >= 1) return f >= 2 ? words.rotten : words.stale;
  }
  if (d.tags.includes('tin')) return it.open ? words.open : words.sealed;
  if (d.category === 'drink' || d.tags.includes('keep_empty')) {
    if (it.uses <= 0) return words.empty;
    if (it.uses >= d.uses) return words.full;
    return it.uses + ' ' + words.of + ' ' + d.uses;
  }
  if (d.weapon || d.tags.includes('tool') || d.category === 'clothing') return conditionWord(it.cond, words);
  if (d.uses > 1) return it.uses + ' ' + words.left;
  if (d.spoil && words.fresh) return words.fresh;
  return words.none;
}

/**
 * Condition as a word: Good, Worn, Damaged, Nearly broken.
 * @param {number} cond 0..100
 * @param {any} words
 * @returns {string}
 */
export function conditionWord(cond, words) {
  if (cond >= 70) return words.good;
  if (cond >= 40) return words.worn;
  if (cond >= 15) return words.damaged;
  return words.nearlyBroken;
}

/**
 * Count of each item id across lists (for checks that nothing is lost or copied).
 * @param {any[][]} lists
 * @returns {Object<string, number>}
 */
export function countItems(lists) {
  /** @type {Object<string, number>} */
  const out = {};
  for (const l of lists) for (const it of l) out[it.id] = (out[it.id] || 0) + it.qty;
  return out;
}
