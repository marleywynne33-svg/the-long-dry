/**
 * Building (Milestone 6, data/buildables.json): fences and wooden walls along tile edges, a door and frame, a crate, a bed, a rain
 * collector and a campfire. A piece is placed on a spot (an edge, or the top-left tile and a facing); canPlace says whether it can go
 * there and why not. The work is a timed action; nothing is used until the bar is full. Built things are kept in sim.built, a list in
 * the order they were made, which the save keeps: loading puts them back in the same order, so doors, furniture and containers get
 * the same numbers they had.
 */
import { orientSize } from '../world/orient.js';
import { placeFurniture } from '../world/objects.js';
import { terrainAt, edgeIndexN, edgeIndexW, FEATURE } from '../world/world.js';
import { isFree } from '../world/collision.js';
import { addStructEdge, removeStructEdge, addBuiltDoor, removeBuiltDoor } from '../world/structs.js';
import { removeFurniture } from '../world/removal.js';
import { buildColliders } from '../world/colliders.js';
import { refreshNav } from '../ai/path.js';
import { countMaterial, takeMaterial, hasTool } from './materials.js';
import { skillLevel, skillBonus, addXp } from './skills.js';
import { addBuiltContainer } from './containers.js';
import { emitNoise } from './noise.js';
import { putOnFloor } from './containers.js';
import { makeItem, takeFromList } from '../entities/items.js';
import { sealedIn } from './sealcheck.js';

/**
 * A buildable by id.
 * @param {any} sim
 * @param {string} id
 * @returns {any|null}
 */
export function structureDef(sim, id) {
  return sim.data.files.buildables.structures.find((s) => s.id === id) || null;
}

/** [x, y, w, d] of a furniture footprint on a spot. */
function footprint(def, spot) {
  const [w, d] = orientSize(def.size[0], def.size[1], spot.face || 'S');
  return [spot.x, spot.y, w, d];
}

/** The two tiles an edge lies between. */
function edgeTiles(spot) {
  return spot.side === 'N' ? [[spot.x, spot.y - 1], [spot.x, spot.y]] : [[spot.x - 1, spot.y], [spot.x, spot.y]];
}

/** The ends of an edge. */
function edgeSegment(spot) {
  return spot.side === 'N' ? [spot.x, spot.y, spot.x + 1, spot.y] : [spot.x, spot.y, spot.x, spot.y + 1];
}

function distToSegment(px, py, s) {
  const vx = s[2] - s[0], vy = s[3] - s[1], len2 = vx * vx + vy * vy || 1e-9;
  const k = Math.max(0, Math.min(1, ((px - s[0]) * vx + (py - s[1]) * vy) / len2));
  return Math.hypot(px - (s[0] + vx * k), py - (s[1] + vy * k));
}

/** The tiles a door opens onto, on both sides: nothing is built there (that would be across its swing). */
function doorTiles(w) {
  const set = new Set();
  for (const d of w.doors) {
    if (d.removed) continue;
    const sides = d.side === 'N' ? [[d.x, d.y - 1], [d.x, d.y]] : [[d.x - 1, d.y], [d.x, d.y]];
    for (const [x, y] of sides) set.add(x + ',' + y);
  }
  return set;
}

/**
 * Can this go on this spot? Returns {ok:true} or {ok:false, why} with a key into text.inventory.why.
 * @param {any} sim
 * @param {string} id buildable id
 * @param {{x:number, y:number, side?:'N'|'W', face?:string}} spot
 * @param {boolean} [ignoreSeal] skip the (slower) check that you are not sealing yourself in
 * @returns {{ok:boolean, why?:string}}
 */
export function canPlace(sim, id, spot, ignoreSeal = false) {
  const def = structureDef(sim, id), w = sim.world, B = sim.data.files.buildables, p = sim.player;
  if (!def) return { ok: false, why: 'gone' };
  const bad = (why) => ({ ok: false, why });
  const noBuild = (x, y) => { const t = w.terrainTypes[terrainAt(w, x, y)]; return !t || B.noBuild.includes(t.id) || t.walkable === false; };
  const bodies = [p, ...sim.zombies.filter((z) => z.state !== 'dead' && !z.dormant)];
  const doors = doorTiles(w);
  const blockedCells = [], blockedEdge = [];
  if (def.kind === 'edge' || def.kind === 'door') {
    if (!spot.side || (spot.side !== 'N' && spot.side !== 'W')) return bad('buildSpot');
    const isN = spot.side === 'N';
    if (spot.x < 0 || spot.y < 0 || spot.x > w.width - (isN ? 1 : 0) || spot.y > w.height - (isN ? 0 : 1)) return bad('buildOff');
    const L = w.levels[0], i = isN ? edgeIndexN(w, spot.x, spot.y) : edgeIndexW(w, spot.x, spot.y);
    if ((isN ? L.edgeN[i] : L.edgeW[i]) || (isN ? L.featN[i] : L.featW[i]) !== FEATURE.none) return bad('buildTaken');
    for (const [x, y] of edgeTiles(spot)) {
      if (x < 0 || y < 0 || x >= w.width || y >= w.height) return bad('buildOff');
      if (noBuild(x, y)) return bad('buildGround');
      if (doors.has(x + ',' + y)) return bad('buildDoor');
      if (def.outdoors) {
        const ri = w.levels[0].room[y * w.width + x];
        if (ri >= 0 && !w.rooms[ri].outdoor) return bad('buildOutdoors');
      }
    }
    const seg = edgeSegment(spot);
    for (const b of bodies) if (distToSegment(b.x, b.y, seg) < (b.r || 0.3) + B.minGap * 0.4) return bad(b === p ? 'buildYou' : 'buildBody');
    for (const f of w.furniture) {
      if (f.removed || !f.solid) continue;
      const near = Math.max(f.collide[0] - seg[0], seg[2] - f.collide[2], f.collide[1] - seg[1], seg[3] - f.collide[3]);
      if (near < 0.08 && f.collide[0] < Math.max(seg[0], seg[2]) + 0.08 && f.collide[2] > Math.min(seg[0], seg[2]) - 0.08 && f.collide[1] < Math.max(seg[1], seg[3]) + 0.08 && f.collide[3] > Math.min(seg[1], seg[3]) - 0.08) return bad('buildFurniture');
    }
    for (const pr of w.props) if (pr.collide && pr.collide.circle && distToSegment(pr.x, pr.y, seg) < pr.collide.circle + 0.1) return bad('buildFurniture');
    blockedEdge.push({ side: spot.side, x: spot.x, y: spot.y, door: def.kind === 'door' });
  } else {
    const [fx, fy, fw, fd] = footprint(def, spot);
    for (let y = fy; y < fy + fd; y++) {
      for (let x = fx; x < fx + fw; x++) {
        if (x < 0 || y < 0 || x >= w.width || y >= w.height) return bad('buildOff');
        if (noBuild(x, y)) return bad('buildGround');
        if (doors.has(x + ',' + y)) return bad('buildDoor');
        if (!isFree(w, x + 0.5, y + 0.5, 0.42, 0)) return bad('buildFurniture');
        if (def.outdoors) {
          const ri = w.levels[0].room[y * w.width + x];
          if (ri >= 0 && !w.rooms[ri].outdoor) return bad('buildOutdoors');
        }
        blockedCells.push([x, y]);
      }
    }
    for (const b of bodies) {
      const dx = Math.max(fx - b.x, 0, b.x - (fx + fw)), dy = Math.max(fy - b.y, 0, b.y - (fy + fd));
      if (Math.hypot(dx, dy) < (b.r || 0.3) + 0.05) return bad(b === p ? 'buildYou' : 'buildBody');
    }
  }
  if (!ignoreSeal && sealedIn(sim, blockedCells, blockedEdge, B.seal.limit)) return bad('buildSeal');
  return { ok: true };
}

/**
 * Why this cannot be started now, or null: tool, skill, materials, then the spot.
 * @param {any} sim
 * @param {string} id
 * @param {any} spot
 * @returns {string|null}
 */
export function buildBlocked(sim, id, spot) {
  const def = structureDef(sim, id);
  if (!def) return 'gone';
  if (sim.player.sleep) return 'readAsleep';
  if (skillLevel(sim, 'carpentry') < def.carpentry) return 'craftSkill';
  if (def.item && !sim.player.inv.some((i) => i.id === def.item)) return 'genNoItem';
  if (def.tools.length && !def.tools.some((t) => hasTool(sim, t))) return 'needHammer';
  if (def.inputs.some((i) => countMaterial(sim, i.item) < i.qty)) return 'craftMaterials';
  if (def.light && !def.light.some((t) => countMaterial(sim, t) > 0)) return 'buildLight';
  return spot ? (canPlace(sim, id, spot).why || null) : null;
}

/**
 * Seconds the work takes, with Carpentry.
 * @param {any} sim
 * @param {any} def
 * @returns {number}
 */
export function buildSeconds(sim, def) {
  return def.seconds * Math.max(0.2, 1 - skillBonus(sim, 'carpentry', 'speed'));
}

/**
 * Put a built thing into the world (used when it is made and again when a save is loaded). Returns the record kept in sim.built.
 * @param {any} sim
 * @param {{kind:string, x:number, y:number, side?:string, face?:string, hp?:number, litres?:number, fuel?:number}} rec
 * @returns {any}
 */
export function applyBuilt(sim, rec) {
  const def = structureDef(sim, rec.kind), w = sim.world;
  if (def.kind === 'edge') {
    const s = addStructEdge(w, { type: rec.kind, wall: def.wall, side: rec.side, x: rec.x, y: rec.y, hp: rec.hp ?? def.hp });
    rec.ref = s.index;
    const c = rec.side === 'N' ? [rec.x, rec.y, rec.x + 1, rec.y] : [rec.x, rec.y, rec.x, rec.y + 1];
    sim.bus.emit('built', { kind: rec.kind, box: c, edge: true });
    cleanPaths(sim);
  } else if (def.kind === 'door') {
    const d = addBuiltDoor(w, { side: rec.side, x: rec.x, y: rec.y, hp: rec.hp ?? def.hp });
    rec.ref = w.doors.indexOf(d);
    sim.bus.emit('built', { kind: 'door', box: rec.side === 'N' ? [rec.x, rec.y, rec.x + 1, rec.y] : [rec.x, rec.y, rec.x, rec.y + 1], edge: true });
    cleanPaths(sim);
  } else {
    const f = placeFurniture(w, sim.data.files.furniture.types, def.furniture, rec.x, rec.y, rec.face || 'S', { building: -1, room: -1 });
    rec.ref = f.id;
    f.built = rec.kind;
    w.colliders = buildColliders(w);
    refreshNav(w, f.collide);
    if (def.furniture === 'built_crate') addBuiltContainer(sim, f);
    if (sim.beds && def.kind === 'furniture' && rec.kind === 'bed') sim.beds.set('b:' + f.id, { id: 'b:' + f.id, where: 'bed', name: f.def.name, box: f.collide.slice(), furn: f.id });
    if (rec.kind === 'collector') sim.water.set('f:' + f.id, { id: 'f:' + f.id, kind: 'collector', name: f.def.name, box: f.collide.slice(), drink: true, safe: true, litres: rec.litres ?? 0, capacity: def.litres });
    if (rec.kind === 'campfire') f.fire = { fuel: rec.fuel ?? sim.data.files.utilities.campfire.startMinutes, lit: rec.lit ?? true };
    if (rec.kind === 'generator') f.gen = { fuel: rec.fuel ?? 0, on: !!rec.on, link: rec.link ?? -1 };
    sim.bus.emit('built', { kind: rec.kind, box: f.collide.slice(), furniture: f.id });
    cleanPaths(sim);
  }
  return rec;
}

/** Zombies' stored routes may run through what was just built (or taken down): make them ask again. */
function cleanPaths(sim) {
  for (const z of sim.zombies) { z.path = null; z.pathGoal = null; }
}

/**
 * The bar has filled: check again, use the materials, make it and put it in the world.
 * @param {any} sim
 * @param {string} id
 * @param {any} spot
 * @returns {{ok:boolean, why?:string}}
 */
export function build(sim, id, spot) {
  const why = buildBlocked(sim, id, spot);
  if (why) return { ok: false, why };
  const def = structureDef(sim, id);
  for (const i of def.inputs) takeMaterial(sim, i.item, i.qty);
  // A generator is the one you carry, set down with the fuel it holds.
  const carried = def.item ? sim.player.inv.find((i) => i.id === def.item) : null;
  if (carried) takeFromList(sim, sim.player.inv, carried.uid, 1);
  if (def.light) { const l = def.light.find((t) => countMaterial(sim, t) > 0); takeMaterial(sim, l, 1); }
  const rec = { kind: id, x: spot.x, y: spot.y };
  if (spot.side) rec.side = spot.side;
  if (def.kind === 'furniture') rec.face = spot.face || 'S';
  if (carried) rec.fuel = carried.uses;
  rec.hp = def.hp ? Math.round(def.hp * (1 + skillBonus(sim, 'carpentry', 'hp'))) : undefined;
  if (rec.hp === undefined) delete rec.hp;
  applyBuilt(sim, rec);
  sim.built.push(rec);
  addXp(sim, 'carpentry', sim.data.files.skills.xp.material * def.inputs.length);
  if (!def.item) sim.stats.built = (sim.stats.built || 0) + 1;
  sim.bus.emit('builtDone', { kind: id });
  return { ok: true };
}

/**
 * Noise at the start of the work (hammering).
 * @param {any} sim
 * @param {string} id
 * @param {any} spot
 * @returns {void}
 */
export function buildNoise(sim, id, spot) {
  const def = structureDef(sim, id);
  if (!def || !def.noise) return;
  emitNoise(sim, spot.x + 0.5, spot.y + 0.5, def.noise, 'hammer');
}

/**
 * The built record for a thing, found by what it is and its number (doors by index, furniture by id, walls by struct index).
 * @param {any} sim
 * @param {'struct'|'door'|'furniture'} what
 * @param {number} ref
 * @returns {any|null}
 */
export function builtRecord(sim, what, ref) {
  const kindOf = (r) => { const d = structureDef(sim, r.kind); return d ? d.kind : ''; };
  return sim.built.find((r) => !r.gone && r.ref === ref && ((what === 'struct' && kindOf(r) === 'edge') || (what === 'door' && kindOf(r) === 'door') || (what === 'furniture' && kindOf(r) === 'furniture'))) || null;
}

/**
 * Why a built thing cannot be taken down now, or null: you need to be near it, and a crate must be empty.
 * @param {any} sim
 * @param {any} rec
 * @returns {string|null}
 */
export function takeDownBlocked(sim, rec) {
  if (!rec || rec.gone) return 'gone';
  const p = sim.player, R = sim.data.files.buildables.reach;
  if (Math.hypot(rec.x + 0.5 - p.x, rec.y + 0.5 - p.y) > R + 1) return 'outOfReach';
  // Picking a generator up needs no tool, only that it is switched off. Taking anything else down is quicker with a hammer or crowbar and possible without.
  if (rec.kind === 'generator') { const g = sim.world.furniture[rec.ref].gen; return g && g.on ? 'genRunning' : null; }
  if (rec.kind === 'crate') { const c = sim.containers.get('f:' + rec.ref); if (c && c.items.length) return 'dismNotEmpty'; }
  return null;
}

/**
 * Take a built thing down: it goes out of the world and half of what it cost (rounded down) lands at your feet.
 * @param {any} sim
 * @param {any} rec
 * @returns {{ok:boolean, why?:string}}
 */
export function takeDown(sim, rec) {
  const why = takeDownBlocked(sim, rec);
  if (why) return { ok: false, why };
  const def = structureDef(sim, rec.kind), w = sim.world, p = sim.player;
  if (def.kind === 'edge') removeStructEdge(w, w.structs[rec.ref]);
  else if (def.kind === 'door') removeBuiltDoor(w, w.doors[rec.ref]);
  else {
    const f = w.furniture[rec.ref];
    if (f.gen) rec.fuel = f.gen.fuel;
    removeFurniture(w, f);
    sim.containers.delete('f:' + f.id); if (sim.beds) sim.beds.delete('b:' + f.id); sim.water.delete('f:' + f.id);
  }
  rec.gone = true;
  if (rec.kind === 'generator') putOnFloor(sim, makeItem(sim, 'generator', { uses: rec.fuel }), p.x, p.y);
  for (const i of def.inputs) {
    const back = Math.floor(i.qty / 2);
    if (back > 0) putOnFloor(sim, makeItem(sim, i.item, { qty: Math.min(back, sim.data.files.items.items.find((q) => q.id === i.item).stack) }), p.x, p.y);
  }
  const box = def.kind === 'furniture' ? null : rec.side === 'N' ? [rec.x, rec.y, rec.x + 1, rec.y] : [rec.x, rec.y, rec.x, rec.y + 1];
  sim.bus.emit('builtGone', { kind: rec.kind, box, edge: !!box });
  cleanPaths(sim);
  return { ok: true };
}

/** Is this buildable a wall or fence on an edge (wall, fence, tall fence)? */
function isEdgeKind(sim, kind) {
  const d = structureDef(sim, kind);
  return !!d && d.kind === 'edge';
}

/**
 * What goes in a save: the list, with the hit points and contents that change.
 * @param {any} sim
 * @returns {any[]}
 */
export function snapshotBuilt(sim) {
  const w = sim.world;
  return sim.built.map((r) => {
    const o = { ...r };
    // hp is what it was built with (its most); cur is what is left. One that zombies broke is gone, as it is in the world.
    if (isEdgeKind(sim, r.kind) && !r.gone) { const s = w.structs[r.ref]; if (s.broken) o.gone = true; else o.cur = s.hp; }
    if (r.kind === 'collector' && !r.gone) { const s = sim.water.get('f:' + r.ref); if (s) o.litres = s.litres; }
    if (r.kind === 'campfire' && !r.gone) { const f = w.furniture[r.ref]; if (f && f.fire) { o.fuel = f.fire.fuel; o.lit = f.fire.lit; } }
    if (r.kind === 'generator' && !r.gone) { const f = w.furniture[r.ref]; if (f && f.gen) { o.fuel = f.gen.fuel; o.on = f.gen.on; o.link = f.gen.link; } }
    return o;
  });
}

/**
 * Put saved built things back in the world, in order (so every door, piece of furniture and container gets its old number).
 * @param {any} sim
 * @param {any[]} list
 * @returns {void}
 */
export function restoreBuilt(sim, list) {
  sim.built.length = 0;
  for (const r of list || []) {
    const rec = { ...r };
    applyBuilt(sim, rec);
    // What is left of a wall or fence's hit points goes back on it (its record keeps the most it was built with).
    if (rec.cur !== undefined && !rec.gone && sim.world.structs[rec.ref]) sim.world.structs[rec.ref].hp = rec.cur;
    delete rec.cur;
    sim.built.push(rec);
    if (rec.gone) { rec.gone = false; takeDownQuiet(sim, rec); }
  }
}

/** Remove a built thing without giving anything back (loading one that was taken down). */
function takeDownQuiet(sim, rec) {
  const def = structureDef(sim, rec.kind), w = sim.world;
  if (def.kind === 'edge') removeStructEdge(w, w.structs[rec.ref]);
  else if (def.kind === 'door') removeBuiltDoor(w, w.doors[rec.ref]);
  else { const f = w.furniture[rec.ref]; removeFurniture(w, f); sim.containers.delete('f:' + f.id); if (sim.beds) sim.beds.delete('b:' + f.id); sim.water.delete('f:' + f.id); }
  rec.gone = true;
}
