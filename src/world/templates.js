/**
 * Stamp a building template (data/buildings/*.json) into the world.
 * Rooms set floors and room ids; walls are derived wherever two different rooms meet
 * (exterior type if one side is outside or an outdoor room, interior type otherwise).
 */
import { ensureLevel, tileIndex, edgeIndexN, edgeIndexW, inBounds } from './world.js';
import { layFence, placeOpening } from './fences.js';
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
  const building = { id: instanceId, index: bIdx, template: t.id, name: t.name, x: ox, y: oy, w: sw, h: sh, power: !!t.power, wired: !!t.power, exteriorWall: t.exteriorWall, rooms: [], roofs: [] };
  w.buildings.push(building);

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

  for (const r of t.roofs || []) {
    const covers = (r.covers || t.rooms.filter((x) => !x.outdoor).map((x) => x.id)).map((id) => {
      const idx = roomByLocalId.get(id);
      if (idx === undefined) throw new Error('Roof in "' + t.id + '" covers unknown room "' + id + '".');
      return idx;
    });
    building.roofs.push({ ...r, rect: [ox + r.rect[0], oy + r.rect[1], r.rect[2], r.rect[3]], covers, building: bIdx });
  }
  return building;
}
