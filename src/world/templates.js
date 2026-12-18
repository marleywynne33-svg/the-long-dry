/**
 * Stamp a building template (data/buildings/*.json) into the world.
 * Rooms set floors and room ids; walls are derived wherever two different rooms meet
 * (exterior type if one side is outside or an outdoor room, interior type otherwise).
 */
import { ensureLevel, tileIndex, edgeIndexN, edgeIndexW, inBounds } from './world.js';
import { layFence, placeOpening, setEdge, edgeType } from './fences.js';
import { makeStair } from './stairs.js';
import { placeFurniture, placeProp } from './objects.js';
import { hashFloat } from '../core/random.js';

/**
 * @param {import('./world.js').World} w
 * @param {any} t template
 * @param {number} ox
 * @param {number} oy
 * @param {string} instanceId
 * @param {{furniture: Object<string, any>, props: Object<string, any>}} defs
 * @param {number} [z]
 * @returns {any} building record
 */
export function stampBuilding(w, t, ox, oy, instanceId, defs, z = 0) {
  const L = ensureLevel(w, z);
  const [sw, sh] = t.size;
  if (!inBounds(w, ox, oy) || !inBounds(w, ox + sw - 1, oy + sh - 1)) throw new Error('Building "' + instanceId + '" does not fit on the map.');
  const bIdx = w.buildings.length;
  const building = { id: instanceId, index: bIdx, template: t.id, name: t.name, x: ox, y: oy, w: sw, h: sh, power: !!t.power, wired: !!t.power, exteriorWall: t.exteriorWall, rooms: [], roofs: [], upRooms: [], stairs: [], storeys: t.upper ? 2 : 1 };
  w.buildings.push(building);
  // An upper floor is stamped later, after the whole ground floor of the map (src/world/mapbuild.js), so that every ground-floor
  // door, window, room and piece of furniture keeps the number it had before upper floors existed (Milestone 6B: old saves load).
  if (t.upper && z === 0) (w.upperQueue = w.upperQueue || []).push({ t, building, defs });

  // Rooms: local grid of room indices (-1 none).
  const local = new Int16Array(sw * sh).fill(-1);
  const roomByLocalId = new Map();
  for (const r of t.rooms) {
    const floor = w.terrainIndex.get(r.floor);
    if (floor === undefined) throw new Error('Room "' + r.id + '" in "' + t.id + '" has unknown floor "' + r.floor + '".');
    const idx = w.rooms.length;
    const room = { index: idx, id: instanceId + ':' + r.id, name: r.name, type: r.type, building: bIdx, outdoor: !!r.outdoor, lit: !!t.power && !r.outdoor, tiles: 0, rects: [] };
    w.rooms.push(room);
    building.rooms.push(idx);
    roomByLocalId.set(r.id, idx);
    for (const [rx, ry, rw, rh] of r.rects) {
      room.rects.push([ox + rx, oy + ry, rw, rh]);
      for (let y = ry; y < ry + rh; y++) {
        for (let x = rx; x < rx + rw; x++) {
          if (x < 0 || y < 0 || x >= sw || y >= sh) throw new Error('Room "' + r.id + '" in "' + t.id + '" goes outside the template.');
          if (local[y * sw + x] !== -1) throw new Error('Rooms overlap at ' + x + ',' + y + ' in "' + t.id + '".');
          local[y * sw + x] = idx;
          const ti = tileIndex(w, ox + x, oy + y);
          L.room[ti] = idx;
          L.terrain[ti] = floor;
          room.tiles++;
        }
      }
    }
  }

  // Walls between different rooms, or between a room and outside.
  const ext = w.wallIndex.get(t.exteriorWall), int = w.wallIndex.get(t.interiorWall);
  if (ext === undefined || int === undefined) throw new Error('Template "' + t.id + '" names an unknown wall type.');
  const roomAtLocal = (x, y) => (x < 0 || y < 0 || x >= sw || y >= sh ? -1 : local[y * sw + x]);
  const wallBetween = (a, b) => {
    if (a === b) return 0;
    const ea = a >= 0 && !w.rooms[a].outdoor, eb = b >= 0 && !w.rooms[b].outdoor;
    if (!ea && !eb) return 0;
    return ea && eb ? int : ext;
  };
  for (let y = 0; y <= sh; y++) {
    for (let x = 0; x < sw; x++) {
      const type = wallBetween(roomAtLocal(x, y - 1), roomAtLocal(x, y));
      if (type) L.edgeN[edgeIndexN(w, ox + x, oy + y)] = type;
    }
  }
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x <= sw; x++) {
      const type = wallBetween(roomAtLocal(x - 1, y), roomAtLocal(x, y));
      if (type) L.edgeW[edgeIndexW(w, ox + x, oy + y)] = type;
    }
  }

  for (const f of t.fences || []) layFence(w, f.type, f.path.map(([x, y]) => [ox + x, oy + y]), z);
  for (const o of t.openings || []) {
    placeOpening(w, { side: o.edge, x: ox + o.at[0], y: oy + o.at[1], kind: o.kind, hinge: o.hinge, name: o.name, building: bIdx, locked: !!o.locked }, z);
  }
  // `face` may be a list (a chair pushed out one way or another): the seed picks, so the same seed always
  // builds the same house. `optional` pieces (a mug, rubbish, a knocked-over drum) turn up by chance.
  const choose = (i, tag, list) => list[Math.floor(hashFloat(bIdx * 977 + i, tag, w.seed) * list.length) % list.length];
  (t.furniture || []).forEach((f, i) => {
    const fx = ox + f.at[0], fy = oy + f.at[1];
    const face = Array.isArray(f.face) ? choose(i, 31, f.face) : f.face || 'S';
    placeFurniture(w, defs.furniture, f.type, fx, fy, face, { building: bIdx, room: L.room[tileIndex(w, fx, fy)] });
  });
  (t.optional || []).forEach((o, i) => {
    if (hashFloat(bIdx * 977 + i, 53, w.seed) >= (o.chance ?? 0.5)) return;
    const fx = ox + o.at[0], fy = oy + o.at[1];
    if (o.prop) placeProp(w, defs.props, o.type, fx, fy, o.rot || 0, { building: bIdx });
    else placeFurniture(w, defs.furniture, o.type, fx, fy, Array.isArray(o.face) ? choose(i, 59, o.face) : o.face || 'S', { building: bIdx, room: L.room[tileIndex(w, Math.floor(fx), Math.floor(fy))] });
  });
  for (const p of t.props || []) placeProp(w, defs.props, p.type, ox + p.at[0], oy + p.at[1], p.rot || 0, { building: bIdx });

  // A building with an upper floor uses that floor's roofs (they sit a storey higher), if it lists its own.
  for (const r of (t.upper && t.upper.roofs) || t.roofs || []) {
    const covers = (r.covers || t.rooms.filter((x) => !x.outdoor).map((x) => x.id)).map((id) => {
      const idx = roomByLocalId.get(id);
      if (idx === undefined) throw new Error('Roof in "' + t.id + '" covers unknown room "' + id + '".');
      return idx;
    });
    building.roofs.push({ ...r, rect: [ox + r.rect[0], oy + r.rect[1], r.rect[2], r.rect[3]], covers, building: bIdx });
  }
  return building;
}

/** Room grid for one floor of a template: local tile -> world room index (-1 none). Adds the rooms to the world. */
function stampRooms(w, L, t, rooms, ox, oy, bIdx, level, into) {
  const [sw, sh] = t.size;
  const local = new Int16Array(sw * sh).fill(-1), byId = new Map();
  for (const r of rooms) {
    const floor = w.terrainIndex.get(r.floor);
    if (floor === undefined) throw new Error('Room "' + r.id + '" in "' + t.id + '" has unknown floor "' + r.floor + '".');
    const idx = w.rooms.length;
    const room = { index: idx, id: w.buildings[bIdx].id + ':' + r.id, name: r.name, type: r.type, building: bIdx, outdoor: !!r.outdoor, lit: !!t.power && !r.outdoor, tiles: 0, rects: [], level };
    w.rooms.push(room);
    into.push(idx);
    byId.set(r.id, idx);
    for (const [rx, ry, rw, rh] of r.rects) {
      room.rects.push([ox + rx, oy + ry, rw, rh]);
      for (let y = ry; y < ry + rh; y++) {
        for (let x = rx; x < rx + rw; x++) {
          if (x < 0 || y < 0 || x >= sw || y >= sh) throw new Error('Room "' + r.id + '" in "' + t.id + '" goes outside the template.');
          if (local[y * sw + x] !== -1) throw new Error('Rooms overlap at ' + x + ',' + y + ' in "' + t.id + '" (level ' + level + ').');
          local[y * sw + x] = idx;
          const ti = tileIndex(w, ox + x, oy + y);
          L.room[ti] = idx;
          L.terrain[ti] = floor;
          room.tiles++;
        }
      }
    }
  }
  return { local, byId };
}

/**
 * Stamp a building's upper floor (level 1) and its stairs (Milestone 6B). Called once the whole ground floor of the map is in.
 * The template's `upper` holds rooms, openings (doors and windows), furniture, optional pieces and props, in the building's own
 * tile coordinates; `stairs` lists flights ({at: [x, y] the strip's smallest tile, rise: N|S|E|W}). Walls are derived as on the
 * ground floor: exterior where an upper room meets nothing. Over each flight the upper floor is a stairwell: void ground with a
 * rail on three sides, open at the top of the flight.
 * @param {import('./world.js').World} w
 * @param {any} t the (mirrored, recoloured) template
 * @param {any} building the record stampBuilding made
 * @param {{furniture: Object<string, any>, props: Object<string, any>}} defs
 * @param {any} floors data/floors.json
 * @returns {void}
 */
export function stampUpper(w, t, building, defs, floors) {
  const z = 1, L = ensureLevel(w, z), L0 = w.levels[0];
  const [sw, sh] = t.size, ox = building.x, oy = building.y, bIdx = building.index, up = t.upper;
  const { local, byId } = stampRooms(w, L, t, up.rooms, ox, oy, bIdx, z, building.upRooms);
  const ext = w.wallIndex.get(up.exteriorWall || t.exteriorWall), int = w.wallIndex.get(up.interiorWall || t.interiorWall);
  if (ext === undefined || int === undefined) throw new Error('Template "' + t.id + '" upper floor names an unknown wall type.');
  const roomAtLocal = (x, y) => (x < 0 || y < 0 || x >= sw || y >= sh ? -1 : local[y * sw + x]);
  const wallBetween = (a, b) => (a === b ? 0 : a >= 0 && b >= 0 ? int : a >= 0 || b >= 0 ? ext : 0);
  for (let y = 0; y <= sh; y++) for (let x = 0; x < sw; x++) { const k = wallBetween(roomAtLocal(x, y - 1), roomAtLocal(x, y)); if (k) L.edgeN[edgeIndexN(w, ox + x, oy + y)] = k; }
  for (let y = 0; y < sh; y++) for (let x = 0; x <= sw; x++) { const k = wallBetween(roomAtLocal(x - 1, y), roomAtLocal(x, y)); if (k) L.edgeW[edgeIndexW(w, ox + x, oy + y)] = k; }
  // Stairs: the flight is solid on the ground floor; above it the upper floor is a hole with a rail on three sides.
  const n = w.width * w.height;
  if (!L0.stair) L0.stair = new Int32Array(n);
  if (!L.hole) L.hole = new Int32Array(n);
  const rail = w.wallIndex.get('rail_stair');
  for (const sp of t.stairs || []) {
    const s = makeStair(w.stairs.length, bIdx, [ox + sp.at[0], oy + sp.at[1]], sp.rise, floors.stairs, floors.storey);
    w.stairs.push(s);
    building.stairs.push(s.id);
    for (const [tx, ty] of s.tiles) {
      const ti = tileIndex(w, tx, ty);
      if (L0.room[ti] < 0 || L.room[ti] < 0) throw new Error('A flight of stairs in "' + t.id + '" is not inside the building on both floors.');
      L0.stair[ti] = s.id + 1;
      L.hole[ti] = s.id + 1;
      L.terrain[ti] = 0;
    }
    const [x0, y0, x1, y1] = s.strip;
    const edges = [];
    for (let x = x0; x < x1; x++) edges.push(['N', x, y0], ['N', x, y1]);
    for (let y = y0; y < y1; y++) edges.push(['W', x0, y], ['W', x1, y]);
    const [hx, hy] = s.highTile, top = s.tiles[s.tiles.length - 1];
    const open = hx === top[0] ? ['N', hx, Math.max(hy, top[1])] : ['W', Math.max(hx, top[0]), hy];
    for (const [side, x, y] of edges) {
      if (side === open[0] && x === open[1] && y === open[2]) continue;
      if (!edgeType(w, side, x, y, z)) setEdge(w, side, x, y, rail, z);
    }
  }
  for (const o of up.openings || []) {
    placeOpening(w, { side: o.edge, x: ox + o.at[0], y: oy + o.at[1], kind: o.kind, hinge: o.hinge, name: o.name, building: bIdx, locked: !!o.locked }, z);
  }
  const choose = (i, tag, list) => list[Math.floor(hashFloat(bIdx * 977 + i, tag, w.seed) * list.length) % list.length];
  (up.furniture || []).forEach((f, i) => {
    const fx = ox + f.at[0], fy = oy + f.at[1];
    const face = Array.isArray(f.face) ? choose(i, 131, f.face) : f.face || 'S';
    placeFurniture(w, defs.furniture, f.type, fx, fy, face, { building: bIdx, room: L.room[tileIndex(w, fx, fy)], z });
  });
  (up.optional || []).forEach((o, i) => {
    if (hashFloat(bIdx * 977 + i, 153, w.seed) >= (o.chance ?? 0.5)) return;
    const fx = ox + o.at[0], fy = oy + o.at[1];
    if (o.prop) placeProp(w, defs.props, o.type, fx, fy, o.rot || 0, { building: bIdx, z });
    else placeFurniture(w, defs.furniture, o.type, fx, fy, Array.isArray(o.face) ? choose(i, 159, o.face) : o.face || 'S', { building: bIdx, room: L.room[tileIndex(w, Math.floor(fx), Math.floor(fy))], z });
  });
  for (const p of up.props || []) placeProp(w, defs.props, p.type, ox + p.at[0], oy + p.at[1], p.rot || 0, { building: bIdx, z });
  // The roofs sit over the upper floor: they cover its rooms too (they hide when you are inside them).
  for (const r of building.roofs) {
    const [rx, ry, rw, rh] = r.rect;
    for (const idx of building.upRooms) if (w.rooms[idx].rects.some(([x, y, a, b]) => x < rx + rw && x + a > rx && y < ry + rh && y + b > ry) && !r.covers.includes(idx)) r.covers.push(idx);
  }
  void byId;
}
