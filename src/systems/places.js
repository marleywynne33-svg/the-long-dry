/**
 * Plain place names for log lines and the death screen: "in the kitchen", "on the verandah",
 * "near the shed", "on the road", "at the creek", "in the paddock".
 */
import { roomAt, terrainAt } from '../world/world.js';
import { buildingLabel } from '../world/names.js';

const LANDMARKS = {
  water_tank: 'the tank', windmill: 'the windmill', woodpile: 'the woodpile', clothesline: 'the clothes line',
  trough: 'the trough', letterbox: 'the letterbox', wheelie_bin: 'the bins',
};

/**
 * Where is (x, y), in words?
 * @param {any} sim
 * @param {number} x
 * @param {number} y
 * @returns {string}
 */
export function placeName(sim, x, y) {
  const w = sim.world, tx = Math.floor(x), ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= w.width || ty >= w.height) return 'out past the fence';
  const r = roomAt(w, tx, ty, 0);
  if (r >= 0) {
    const room = w.rooms[r];
    const name = String(room.name || 'room').toLowerCase();
    return (room.type === 'verandah' ? 'on the ' : 'in the ') + name;
  }
  const t = w.terrainTypes[terrainAt(w, tx, ty, 0)];
  if (t.id === 'bitumen') return 'on the road';
  if (t.id === 'creekbed' || t.id === 'water') return 'at the creek';
  // Nearest building or landmark within a few metres.
  let best = null, bd = 7;
  for (const b of w.buildings) {
    const bx = b.x + (b.w || 0) / 2, by = b.y + (b.h || 0) / 2;
    const d = Math.max(0, Math.hypot(x - bx, y - by) - Math.max(b.w || 0, b.h || 0) / 2);
    if (d < bd) { bd = d; best = b.kind === 'shed' || /shed/i.test(b.name || '') ? 'the shed' : 'the house'; }
  }
  for (const p of w.props) {
    const label = LANDMARKS[p.type];
    if (!label) continue;
    const d = Math.hypot(x - p.x, y - p.y);
    if (d < bd) { bd = d; best = label; }
  }
  for (const d of w.doors) {
    if (d.kind !== 'gate') continue;
    const gx = d.side === 'N' ? d.x + 0.5 : d.x, gy = d.side === 'N' ? d.y : d.y + 0.5;
    const dist = Math.hypot(x - gx, y - gy);
    if (dist < Math.min(bd, 4)) { bd = dist; best = 'the ' + String(d.name).toLowerCase(); }
  }
  if (best) return 'near ' + best;
  return 'in the paddock';
}

/**
 * A short name for where you are, for the save slots: the building you are in, else the street, else
 * the shop or farm you are near, else the part of the map, else the block of the map (the Pryor place),
 * else the map's name.
 * @param {any} sim
 * @returns {string}
 */
export function summaryPlace(sim) {
  const w = sim.world, p = sim.player, tx = Math.floor(p.x), ty = Math.floor(p.y);
  const r = tx >= 0 && ty >= 0 && tx < w.width && ty < w.height ? roomAt(w, tx, ty, 0) : -1;
  const inBlock = (w.blocks || []).find((b) => p.x >= b.x && p.x < b.x + b.w && p.y >= b.y && p.y < b.y + b.h);
  const ms = sim.data.files.mapscreen;
  const street = (w.streets || []).find((s) => p.x >= s.rect[0] && p.x < s.rect[0] + s.rect[2] && p.y >= s.rect[1] && p.y < s.rect[1] + s.rect[3]);
  if (r >= 0 && w.rooms[r].building >= 0) {
    const b = w.buildings[w.rooms[r].building];
    if (inBlock && !w.districts) return inBlock.title;
    return buildingLabel(ms, b) || (/^house_/.test(b.template) ? 'A house in town' : b.name);
  }
  if (street) return street.name;
  // Close to a named place (a shop, a farm).
  let near = null, nd = 18;
  for (const b of w.buildings) {
    const name = buildingLabel(ms, b);
    if (!name) continue;
    const dx = Math.max(b.x - p.x, 0, p.x - (b.x + b.w)), dy = Math.max(b.y - p.y, 0, p.y - (b.y + b.h)), d = Math.hypot(dx, dy);
    if (d < nd) { nd = d; near = name; }
  }
  if (near && !(inBlock && near === 'Pryor place')) return 'Near ' + near;
  if (inBlock) return inBlock.title;
  const d = (w.districts || []).find((q) => q.rects.some((rc) => p.x >= rc[0] && p.x < rc[0] + rc[2] && p.y >= rc[1] && p.y < rc[1] + rc[3]));
  return d ? d.name : w.mapName;
}
