/**
 * The town map (Milestone 5): lays out data/maps/carrow.json from the brief's tables: roads, rail,
 * footpaths, the creek, the town centre, houses and scenery. The Pryor place is stamped in as a block (never edited).
 * Farms and the outskirts are in outskirts.mjs.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { lcg } from './kit.mjs';
import { outskirts } from './outskirts.mjs';

const PATH = new URL('../../data/maps/carrow.json', import.meta.url);

export function layOutTown(templates) {
  const m = JSON.parse(readFileSync(PATH, 'utf8'));
  const terrain = [], buildings = [], furniture = [], props = [], scatter = [], fences = [];
  const rect = (t, x, y, w, h, extra = {}) => terrain.push({ op: 'rect', t, rect: [x, y, w, h], ...extra });
  // A template exists if this run wrote it or the file is already in data/buildings (the Pryor farmhouse is).
  const has = (id) => templates.includes(id) || existsSync(new URL('../../data/buildings/' + id + '.json', import.meta.url));
  const R = lcg('carrow-town');

  // Ground: dry grass everywhere, with patches of scrub and bare red dirt.
  terrain.push({ op: 'noise', t: 'scrub', rect: [0, 0, 320, 192], scale: 0.06, threshold: 0.5 });
  terrain.push({ op: 'noise', t: 'dirt', rect: [0, 0, 320, 192], scale: 0.11, threshold: 0.82 });
  terrain.push({ op: 'noise', t: 'scrub', rect: [128, 192, 192, 128], scale: 0.06, threshold: 0.5 });
  terrain.push({ op: 'noise', t: 'dirt', rect: [128, 192, 192, 128], scale: 0.11, threshold: 0.84 });

  // The railway along y 34 to 39: a bed of ballast with a track down the middle.
  rect('ballast', 0, 34, 320, 6);
  furniture.push({ type: 'rail_x', at: [0, 36], repeat: { n: 320, dx: 1, dy: 0 } });
  // The dry creek, with waterholes.
  terrain.push({ op: 'line', t: 'creekbed', width: 3, points: [[150, 319], [165, 285], [200, 268], [235, 262], [265, 240], [290, 232], [319, 205]] });
  for (const [x, y, rx, ry] of [[165.5, 285.5, 2.4, 1.5], [200.5, 268.5, 2.0, 1.3], [235.5, 262.5, 2.6, 1.6], [290.5, 232.5, 2.2, 1.4]]) terrain.push({ op: 'ellipse', t: 'water', at: [x, y], r: [rx, ry] });

  // Pryor link road and its bend (Phase A).
  rect('dirt', 60, 128, 8, 56); rect('dirt', 60, 184, 76, 8); rect('dirt', 128, 192, 8, 84);
  rect('dirt', 128, 268, 8, 2); rect('bitumen', 128, 270, 8, 4, { roadLine: 272 }); rect('dirt', 128, 274, 8, 2);
  // Silo Road (dirt) and the sealed streets, each with its dashed line.
  rect('dirt', 204, 56, 100, 6);
  rect('bitumen', 20, 120, 300, 8, { roadLine: 124 });
  rect('bitumen', 196, 44, 8, 206, { roadLineX: 200 });
  rect('bitumen', 92, 75, 104, 6, { roadLine: 78 });
  rect('bitumen', 92, 170, 104, 6, { roadLine: 173 });
  // Footpaths along Main Street through the town centre, and in front of the shops.
  rect('concrete', 110, 116, 176, 4); rect('concrete', 110, 128, 176, 4);

  const put = (template, x, y, extra = {}) => { if (has(template)) buildings.push({ template, at: [x, y], id: extra.id || template, ...extra }); };
  // Town centre. South of Main Street the front is on the north side as authored; north of it, mirrored.
  const SIGN = { foodmart: ['foodmart', 14], pub: ['dry_paddock', 12], servo: ['brigalow', 10], chemist: ['chemist', 9], clinic: ['clinic', 12], police: ['police', 6], hardware: ['mulga', 11], hall: ['hall', 9], school: ['school', 11], rural: ['rural', 14] };
  const W = { foodmart: 28, pub: 22, servo: 18, chemist: 12, clinic: 18, police: 16, hardware: 24, hall: 20, school: 40, rural: 22 };
  const H = { foodmart: 22, pub: 18, servo: 16, chemist: 14, clinic: 18, police: 16, hardware: 18, hall: 16, school: 30, rural: 16 };
  const centre = [
    ['pub', 150, 98, true, '#8a3b2e'], ['servo', 228, 98, true, '#b8453b'], ['police', 208, 98, true, '#3f5a86'], ['hall', 122, 98, true, '#4a6a52'], ['rural', 254, 98, true, '#7a8a5a'],
    ['foodmart', 150, 132, false, '#8b956f'], ['chemist', 182, 132, false, '#aeb6b4'], ['clinic', 208, 132, false, '#a9b0b2'], ['hardware', 120, 132, false, '#9b6a3a'], ['school', 232, 134, false, '#8c9396'],
  ];
  for (const [id, x, y, north, roofColour] of centre) {
    put(id, x, y, { ...(north ? { mirror: 'y' } : {}), roof: roofColour });
    const [signId, len] = SIGN[id];
    const sx = x + Math.floor((W[id] - len) / 2);
    furniture.push(north ? { type: 'sign_' + signId + '_s', at: [sx, y + H[id] - 1] } : { type: 'sign_' + signId, at: [sx, y] });
  }

  // 30 houses on 11 x 11 lots. Rows north of a street face south; rows south of it face north (mirrored).
  const LOTS = [[92, 62], [106, 62], [120, 62], [134, 62], [148, 62], [162, 62], [176, 62], [92, 83], [106, 83], [120, 83], [134, 83], [148, 83], [162, 83], [176, 83], [92, 158], [106, 158], [120, 158], [134, 158], [148, 158], [162, 158], [176, 158], [92, 177], [106, 177], [120, 177], [134, 177], [148, 177], [162, 177], [176, 177], [74, 96], [74, 135]];
  const SOUTH_OF_STREET = new Set([83, 177, 135]);
  const WALLS = ['weatherboard', 'wb_white', 'wb_green', 'wb_blue', 'wb_yellow', 'brick_red', 'brick_brown', 'brick_cream', 'fibro_pale', 'fibro_mint'];
  const ROOFS = ['#8a8f92', '#7b6a58', '#9a4a3a', '#4f6a54', '#6a7d8c', '#a0a6a8', '#8c5a3a'];
  const PLANS = ['a', 'b', 'c', 'd', 'e', 'f'];
  const SIZE = { a: [10, 11], b: [11, 11], c: [9, 11], d: [11, 11], e: [8, 11], f: [11, 10] };
  // Milestone 6B: about ten of the houses are two-storey: every other B and D house (4 of 7, 3 of 6) and the first three F houses.
  // The rest of those designs stay single-storey (`single`), as they were in 0.6.0. No extra random numbers are drawn.
  const seen = { b: 0, d: 0, f: 0 };
  const twoStorey = (plan) => { if (!(plan in seen)) return false; const k = seen[plan]++; return plan === 'f' ? k < 3 : k % 2 === 0; };
  LOTS.forEach(([lx, ly], i) => {
    const plan = PLANS[(i * 5 + Math.floor(R() * 3)) % PLANS.length];
    const single = (plan === 'b' || plan === 'd' || plan === 'f') && !twoStorey(plan);
    const south = SOUTH_OF_STREET.has(ly);
    const flipX = R() < 0.5;
    const mirror = (south ? 'y' : '') + (flipX ? 'x' : '');
    const [pw, ph] = SIZE[plan];
    const lock = [];
    if (R() < 0.4) lock.push('Back door');
    if (R() < 0.12) lock.push('Front door');
    put('house_' + plan, lx + Math.floor((11 - pw) / 2), ly + (south ? 0 : 11 - ph), { id: 'house_' + (i + 1), ...(mirror ? { mirror } : {}), wall: R.pick(WALLS), roof: R.pick(ROOFS), ...(lock.length ? { lock } : {}), ...(single ? { single: true } : {}) });
    // A letterbox out the front of the lot, a wheelie bin at the back, a tree in the yard.
    const frontY = south ? ly - 0.4 : ly + 11.4;
    props.push({ type: 'letterbox', at: [lx + 1.5 + Math.floor(R() * 7), frontY] });
    // The bin keeps clear of the back door (its tile is read from the template, then mirrored with the house).
    const hx = lx + Math.floor((11 - pw) / 2);
    const tpl = JSON.parse(readFileSync(new URL('../../data/buildings/house_' + plan + '.json', import.meta.url), 'utf8'));
    const back = (tpl.openings || tpl.doors || []).find((o) => o.name === 'Back door');
    const doorX = back ? hx + (flipX ? pw - 1 - back.at[0] : back.at[0]) : hx;
    let binX = lx + 1 + R() * 9;
    if (Math.abs(binX - (doorX + 0.5)) < 2) binX = doorX + 0.5 + (binX < doorX + 0.5 ? -2.2 : 2.2);
    binX = Math.min(lx + 10.5, Math.max(lx + 0.5, binX));
    props.push({ type: 'wheelie_bin', at: [binX, south ? ly + 11.8 : ly - 0.8] });
  });

  // Abandoned cars along the streets (scenery until Milestone 9).
  const CARS = ['car_red', 'car_blue', 'car_white', 'car_green', 'car_ute'];
  for (const [x, y, face] of [[126, 121, 'S'], [158, 121, 'S'], [188, 125, 'S'], [233, 125, 'S'], [262, 121, 'S'], [145, 124, 'S'], [200, 150, 'E'], [200, 196, 'E'], [118, 76, 'S'], [150, 171, 'S'], [66, 150, 'E']]) {
    const f = CARS[Math.floor(R() * CARS.length)];
    furniture.push({ type: f, at: [face === 'E' ? x : x, y], face });
  }

  // Trees and saltbush across the open ground (clear of buildings, roads and each other).
  scatter.push({ type: 'gum_tree', count: 150, rect: [20, 20, 280, 170], on: ['grass', 'scrub'], clearance: 3 });
  scatter.push({ type: 'shrub', count: 260, rect: [20, 20, 280, 170], on: ['grass', 'scrub', 'dirt'], clearance: 1.6 });
  scatter.push({ type: 'rock', count: 40, rect: [20, 20, 280, 170], on: ['grass', 'scrub', 'dirt'], clearance: 1.8 });
  scatter.push({ type: 'gum_tree', count: 70, rect: [136, 192, 184, 128], on: ['grass', 'scrub'], clearance: 3 });
  scatter.push({ type: 'shrub', count: 130, rect: [136, 192, 184, 128], on: ['grass', 'scrub', 'dirt'], clearance: 1.6 });

  const extra = outskirts({ put, rect, terrain, furniture, props, scatter, fences, has, R });
  m.terrain = terrain; m.buildings = buildings; m.furniture = furniture; m.props = props; m.scatter = scatter; m.fences = fences;
  // The old map's road barriers (a wall of props at the Pryor road's east end) are hidden so you can leave.
  m.blocks[0].hide = [{ type: 'barrier', rect: [100, 74, 108, 86] }];
  // Street names, for the save slots and the log ("on Main Street").
  m.streets = [
    { name: 'Main Street', rect: [20, 120, 300, 8] }, { name: 'Station Road', rect: [196, 28, 8, 222] }, { name: 'Wattle Street', rect: [92, 75, 104, 6] },
    { name: 'Kurrajong Street', rect: [92, 170, 104, 6] }, { name: 'Silo Road', rect: [204, 56, 100, 6] }, { name: 'Pryor link road', rect: [60, 128, 8, 64] },
    { name: 'Carrow Creek Road', rect: [128, 184, 8, 92] },
  ];
  // Where the zombies start (Milestone 5): about 250 in all. `inside` is the share that wait indoors.
  // Overlapping rectangles are fine: they only say where to look for a spot.
  m.districts = [
    { id: 'centre', name: 'Town centre', zombies: 100, inside: 0.25, rects: [[110, 92, 180, 74]] },
    { id: 'residential', name: 'Residential streets', zombies: 90, inside: 0.3, rects: [[72, 60, 128, 36], [72, 96, 14, 54], [72, 156, 128, 34]] },
    { id: 'outskirts', name: 'The outskirts', zombies: 30, inside: 0.15, rects: [[266, 40, 30, 16], [226, 40, 26, 14], [24, 92, 44, 24], [232, 184, 56, 40], [24, 44, 36, 26], [282, 66, 30, 28]] },
    { id: 'rural', name: 'Farms and bush', zombies: 30, inside: 0.1, rects: [[12, 136, 36, 32], [96, 8, 36, 20], [164, 8, 36, 20], [280, 136, 36, 32], [140, 194, 40, 36], [214, 276, 44, 36], [274, 262, 40, 36], [0, 192, 128, 128]] },
  ];
  // Six of the rural ones start 25 to 45 m from the player; none within 20 m of the start or inside the Pryor house.
  m.spawn = { nearStart: { district: 'rural', count: 6, min: 25, max: 45 }, keepClear: { distance: 20, buildings: ['house'] } };
  m.items = m.items || [];
  writeFileSync(PATH, JSON.stringify(m, null, 1) + '\n');
  console.log('town:', buildings.length, 'buildings,', furniture.length, 'scenery pieces,', props.length, 'props,', terrain.length, 'terrain ops', extra || '');
}
