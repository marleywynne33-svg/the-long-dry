/**
 * Upper floors (Milestone 6B). addUpper() gives a finished ground-floor template a second storey: rooms over the ground
 * floor's footprint (or less), doors between them, windows on their outside walls, furniture, and the flights of stairs.
 * The ground floor is never changed: a flight only goes where 0.6.0 had no furniture, and the generator stops with an error
 * if one would not. The result is written into the template as `upper` and `stairs` (see src/world/templates.js stampUpper).
 */
import { Tpl, footprint } from './kit.mjs';

/** Every tile some piece of furniture, optional piece or prop of the ground floor stands on. */
function furnishedTiles(t) {
  const out = new Set();
  const mark = (x0, y0, w, d) => { for (let y = Math.floor(y0); y < Math.ceil(y0 + d); y++) for (let x = Math.floor(x0); x < Math.ceil(x0 + w); x++) out.add(x + ',' + y); };
  for (const f of [...t.t.furniture, ...t.t.optional.filter((o) => !o.prop)]) {
    const [w, d] = footprint(f.type, Array.isArray(f.face) ? f.face[0] : f.face || 'S');
    // A piece that may be turned either way could cover either footprint.
    mark(f.at[0], f.at[1], w, d);
    if (Array.isArray(f.face)) for (const fc of f.face) { const [a, b] = footprint(f.type, fc); mark(f.at[0], f.at[1], a, b); }
  }
  for (const p of [...t.t.props, ...t.t.optional.filter((o) => o.prop)]) out.add(Math.floor(p.at[0]) + ',' + Math.floor(p.at[1]));
  return out;
}

/** The tiles of a flight (a strip 1 x 3) and its two landings. */
export function stairTiles(s) {
  const [x, y] = s.at, alongY = s.rise === 'N' || s.rise === 'S';
  const strip = [0, 1, 2].map((k) => (alongY ? [x, y + k] : [x + k, y]));
  const low = s.rise === 'N' ? [x, y + 3] : s.rise === 'S' ? [x, y - 1] : s.rise === 'E' ? [x - 1, y] : [x + 3, y];
  const high = s.rise === 'N' ? [x, y - 1] : s.rise === 'S' ? [x, y + 3] : s.rise === 'E' ? [x + 3, y] : [x - 1, y];
  return { strip, low, high };
}

/**
 * Give template `t` (a Tpl, already furnished) an upper floor.
 * @param {any} t ground-floor Tpl
 * @param {{rooms: Object<string, [string, string, string, number[][]]>, links: string[][], stairs: {at:number[], rise:string}[],
 *   windows?: Object<string, any>, furnish?: Object<string, any[]>, keep?: number[][], ext?: string, int?: string, place?: (u: any) => void}} plan
 * @returns {string[]} warnings
 */
export function addUpper(t, plan) {
  const id = t.t.id, taken = furnishedTiles(t);
  const groundRoom = (x, y) => t.tileRoom(x, y);
  for (const s of plan.stairs) {
    const { strip, low } = stairTiles(s);
    for (const [x, y] of [...strip, low]) {
      if (taken.has(x + ',' + y)) throw new Error(id + ': the stairs at ' + s.at + ' would stand on furniture at ' + x + ',' + y + ' (0.6.0 ground floor)');
      const r = groundRoom(x, y);
      if (!r || t.isOutdoor(r)) throw new Error(id + ': the stairs at ' + s.at + ' are not inside at ' + x + ',' + y);
    }
  }
  const u = new Tpl(id + '_upper', t.t.name, t.w, t.h, { ext: plan.ext || t.t.exteriorWall, int: plan.int || t.t.interiorWall, power: t.t.power });
  for (const [rid, [name, type, floor, rects]] of Object.entries(plan.rooms)) u.room(rid, name, type, floor, rects);
  // The stairwell and the top of each flight stay clear; so does whatever the plan keeps (a way along the landing).
  for (const s of plan.stairs) {
    const { strip, high } = stairTiles(s);
    for (const [x, y] of strip) u.claim(x, y, 1, 1, 'the stairwell');
    u.claim(high[0], high[1], 1, 1, 'the top of the stairs');
  }
  for (const [x, y, w, d] of plan.keep || []) u.keep(x, y, w, d);
  for (const [a, b, name, o] of plan.links) u.connect(a, b, name, o || {});
  for (const [rid, o] of Object.entries(plan.windows || {})) u.autoWindows(rid, o || { every: 2 });
  u.keepDoors();
  if (plan.place) plan.place(u);
  for (const [rid, spec] of Object.entries(plan.furnish || {})) u.furnishRoom(rid, spec);
  t.t.upper = { rooms: u.t.rooms, openings: u.t.openings, furniture: u.t.furniture, optional: u.t.optional, props: u.t.props, ...(plan.ext ? { exteriorWall: plan.ext } : {}), ...(plan.int ? { interiorWall: plan.int } : {}) };
  t.t.stairs = plan.stairs.map((s) => ({ at: s.at.slice(), rise: s.rise }));
  return (u.warnings || []).map((w) => 'upstairs ' + w);
}
