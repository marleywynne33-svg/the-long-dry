/**
 * Farms, outskirts and bush (Milestone 5, Phase E): seven farms with houses, sheds, windmills or tanks and
 * fences; the grain silos; the rail siding; the caravan park; the footy oval and clubrooms; the cemetery; the
 * rubbish tip; dirt tracks; and bushland. Positions come from the brief's tables.
 */

/** A rectangular fence path; gates are {side:'N'|'S'|'E'|'W', at: tile along the side, name}. */
function ring(type, x, y, w, h, gates = []) {
  const gs = [];
  for (const g of gates) {
    const pair = g.double === false ? [0] : [0, 1];
    pair.forEach((k, i) => {
      const hinge = i === 0 ? 'start' : 'end';
      if (g.side === 'S') gs.push({ edge: 'N', at: [g.at + k, y + h], hinge, name: g.name });
      else if (g.side === 'N') gs.push({ edge: 'N', at: [g.at + k, y], hinge, name: g.name });
      else if (g.side === 'E') gs.push({ edge: 'W', at: [x + w, g.at + k], hinge, name: g.name });
      else gs.push({ edge: 'W', at: [x, g.at + k], hinge, name: g.name });
    });
  }
  return { type, path: [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]], ...(gs.length ? { gates: gs } : {}) };
}

const FARMS = [
  { name: 'Kerrigan', at: [12, 136, 36, 32], house: 'farmhouse_weatherboard', flip: false, gate: { side: 'E', at: 148 }, mill: true, wall: 'wb_white', roof: '#9a4a3a', lock: ['Back door'], track: [48, 147, 12, 4] },
  { name: 'Osei', at: [96, 8, 36, 20], house: 'farmhouse_b', flip: true, gate: { side: 'S', at: 110 }, mill: false, wall: 'wb_green', roof: '#8a8f92', lock: [], track: [100, 28, 100, 5] },
  { name: 'Delaney', at: [164, 8, 36, 20], house: 'farmhouse_weatherboard', flip: false, gate: { side: 'S', at: 186 }, mill: true, wall: 'wb_yellow', roof: '#6a7d8c', lock: ['Front door', 'Back door'], track: [186, 28, 18, 5] },
  { name: 'Vukovic', at: [280, 136, 36, 32], house: 'farmhouse_b', flip: true, gate: { side: 'N', at: 296 }, mill: false, wall: 'brick_red', roof: '#7b6a58', lock: ['Back door'], track: [296, 128, 4, 8] },
  { name: 'Nguyen', at: [140, 194, 40, 36], house: 'farmhouse_weatherboard', flip: true, gate: { side: 'W', at: 210 }, mill: true, wall: 'fibro_pale', roof: '#8c5a3a', lock: [], track: [136, 209, 4, 4] },
  { name: 'Amaro', at: [214, 276, 44, 36], house: 'farmhouse_b', flip: false, gate: { side: 'N', at: 222 }, mill: false, wall: 'wb_blue', roof: '#a0a6a8', lock: ['Back door'], track: null },
  { name: 'Whitlock', at: [274, 262, 40, 36], house: 'farmhouse_weatherboard', flip: true, gate: { side: 'W', at: 273 }, mill: true, wall: 'brick_brown', roof: '#4f6a54', lock: ['Front door'], track: null },
];

export function outskirts({ put, rect, terrain, furniture, props, scatter, fences, has, R }) {
  const note = [];

  // ---- Dirt tracks that join the farms to the roads ----
  rect('dirt', 196, 28, 8, 16);               // Station Road carries on over the line to the Delaney farm
  rect('dirt', 204, 250, 7, 22);              // the southern track from the end of Station Road
  rect('dirt', 205, 272, 69, 4);              // along the north of Amaro and Whitlock
  rect('dirt', 222, 275, 4, 1);
  for (const f of FARMS) if (f.track) rect('dirt', ...f.track);

  // ---- Farms ----
  for (const f of FARMS) {
    const [px, py, pw, ph] = f.at;
    const X = (xl, wl = 0) => (f.flip ? px + pw - xl - wl : px + xl);
    const id = f.name.toLowerCase();
    const hw = f.house === 'farmhouse_b' ? 15 : 14, hh = f.house === 'farmhouse_b' ? 12 : 13;
    const m = f.flip ? { mirror: 'x' } : {};
    // The paddock fence and the yard fence round the house.
    const gate = f.gate;
    fences.push(ring('fence_wire', px, py, pw, ph, [{ ...gate, name: f.name + ' gate' }]));
    fences.push(ring('fence_rail', X(1, 19), py + 1, 19, 17, [{ side: 'S', at: X(9, 2), name: 'Front gate' }, { side: f.flip ? 'W' : 'E', at: py + 9, name: 'Side gate', double: false }]));
    if (has(f.house)) put(f.house, X(3, hw), py + 3, { id: id + '_house', wall: f.wall, roof: f.roof, ...m, ...(f.lock.length ? { lock: f.lock } : {}) });
    if (has('farm_shed')) put('farm_shed', X(22, 12), py + 3, { id: id + '_shed', ...m, wall: 'iron_cream', roof: '#7f8a8d', ...(R() < 0.5 ? { lock: ['Side door'] } : {}) });
    // In the yard: the tank beside the house, the line, the woodpile.
    props.push({ type: 'water_tank', at: [X(18.7), py + 8] });
    props.push({ type: 'clothesline', at: [X(18.7), py + 3.8] });
    props.push({ type: 'woodpile', at: [X(18.7), py + 13] });
    props.push({ type: 'letterbox', at: [gate.side === 'S' ? gate.at - 0.8 : gate.side === 'N' ? gate.at - 0.8 : (gate.side === 'E' ? px + pw + 0.6 : px - 0.6), gate.side === 'S' ? py + ph + 0.4 : gate.side === 'N' ? py - 0.6 : gate.at - 0.8] });
    // Out in the paddock: a windmill and trough (or a second tank), hay, a ute. The way out of the shed door stays clear.
    const wx = X(33), wy = py + 15.5;
    if (f.mill) { props.push({ type: 'windmill', at: [wx, wy] }); props.push({ type: 'trough', at: [X(31), py + 17.6] }); }
    else { props.push({ type: 'water_tank', at: [wx, wy] }); props.push({ type: 'trough', at: [X(31), py + 17.6] }); }
    furniture.push({ type: 'hay_bale', at: [Math.floor(X(23, 1)), py + 14] }, { type: 'hay_bale', at: [Math.floor(X(24, 1)), py + 14] }, { type: 'hay_bale', at: [Math.floor(X(23, 1)), py + 15] });
    furniture.push({ type: R.pick(['car_ute', 'car_white', 'car_green']), at: [Math.floor(X(26, 4)), py + 17], face: 'S' });
    if (ph > 24) {
      // The big plots also have an old tractor out the back and a spare paddock fence line.
      furniture.push({ type: 'tractor', at: [Math.floor(X(8, 3)), py + 24], face: 'S' });
      fences.push({ type: 'fence_wire', path: [[px + 1, py + ph - 8], [px + pw - 1, py + ph - 8]] });
      props.push({ type: 'trough', at: [X(30), py + ph - 4] }, { type: 'dead_tree', at: [X(12), py + ph - 4.5] });
    }
    props.push({ type: 'rubbish', at: [X(21.5), py + 11] }, { type: 'wheelie_bin', at: [X(4), py + 17.4] });
    scatter.push({ type: 'gum_tree', count: ph > 24 ? 9 : 4, rect: [px + 1, py + 1, pw - 2, ph - 2], on: ['grass', 'scrub'], clearance: 2.5 });
    scatter.push({ type: 'shrub', count: ph > 24 ? 14 : 7, rect: [px + 1, py + 1, pw - 2, ph - 2], on: ['grass', 'scrub', 'dirt'], clearance: 1.4 });
  }

  // ---- Grain silos and the rail siding ----
  rect('gravel', 266, 40, 30, 16);
  for (const x of [268, 273, 278]) furniture.push({ type: 'silo', at: [x, 42] });
  if (has('grain_office')) put('grain_office', 284, 44, { id: 'silo_office', roof: '#7f8a8d' });
  furniture.push({ type: 'hay_bale', at: [270, 49] }, { type: 'hay_bale', at: [271, 49] }, { type: 'hay_bale', at: [270, 50] }, { type: 'crate_stack', at: [276, 49] }, { type: 'drum', at: [277, 49] }, { type: 'drum', at: [279, 50] });
  fences.push(ring('fence_wire', 266, 40, 30, 16, [{ side: 'S', at: 280, name: 'Silo gate' }]));
  rect('gravel', 226, 40, 26, 14);
  if (has('siding_shed')) put('siding_shed', 228, 42, { id: 'siding_shed', roof: '#5f7a64', ...(R() < 0.5 ? { lock: ['Side door'] } : {}) });
  furniture.push({ type: 'crate_stack', at: [230, 53] }, { type: 'crate_stack', at: [231, 53] }, { type: 'drum', at: [245, 53] });

  // ---- Brolga Caravan Park: 44 x 24 at (24, 92) ----
  fences.push(ring('fence_wire', 24, 92, 44, 24, [{ side: 'S', at: 30, name: 'Park gate' }]));
  rect('dirt', 28, 105, 38, 2); rect('dirt', 30, 107, 2, 9);
  if (has('park_office')) put('park_office', 38, 108, { id: 'park_office', wall: 'wb_green', roof: '#6a7d8c' });
  if (has('amenities')) put('amenities', 56, 94, { id: 'amenities', roof: '#8a8f92' });
  [[26, 96, 'a', 0], [32, 96, 'b', 1], [38, 96, 'c', 0], [44, 96, 'a', 1], [26, 106, 'b', 0], [48, 107, 'c', 1], [54, 107, 'a', 0], [60, 107, 'b', 1], [50, 96, 'c', 1]].forEach(([x, y, k, mx], i) => {
    if (has('caravan_' + k)) put('caravan_' + k, x, y, { id: 'caravan_' + (i + 1), ...(mx ? { mirror: 'x' } : {}), ...(R() < 0.25 ? { lock: ['Caravan door'] } : {}) });
  });
  furniture.push({ type: 'car_white', at: [57, 102], face: 'S' }, { type: 'car_blue', at: [34, 111], face: 'S' });
  props.push({ type: 'wheelie_bin', at: [51.5, 106] }, { type: 'woodpile', at: [66.5, 112] }, { type: 'rubbish', at: [47.5, 112.5] }, { type: 'gum_tree', at: [66, 100] }, { type: 'gum_tree', at: [48, 94.5] });

  // ---- Footy oval and clubrooms: 56 x 40 at (232, 184) ----
  terrain.push({ op: 'ellipse', t: 'oval', at: [260, 207], r: [26, 15] });
  fences.push(ring('fence_rail', 232, 184, 56, 40, [{ side: 'W', at: 200, name: 'Oval gate' }]));
  if (has('clubrooms')) put('clubrooms', 236, 185, { id: 'clubrooms', roof: '#9a4a3a', ...(R() < 0.5 ? { lock: ['Back door'] } : {}) });
  for (const gx of [236, 283]) for (const gy of [204, 206, 208, 210]) furniture.push({ type: 'goalpost', at: [gx, gy] });
  furniture.push({ type: 'bench', at: [250, 196] }, { type: 'bench', at: [262, 196] }, { type: 'bench', at: [274, 196] });

  // ---- Cemetery: 36 x 26 at (24, 44) ----
  fences.push(ring('fence_picket', 24, 44, 36, 26, [{ side: 'S', at: 40, name: 'Cemetery gate' }]));
  rect('dirt', 40, 56, 2, 14); rect('dirt', 28, 56, 28, 2);
  for (let row = 0; row < 4; row++) for (let col = 0; col < 9; col++) {
    const x = 28 + col * 3, y = 47 + row * 3 + (row > 1 ? 4 : 0);
    if (x >= 38 && x <= 42) continue;
    furniture.push({ type: 'headstone', at: [x, y], face: R() < 0.8 ? 'S' : 'E' });
  }
  props.push({ type: 'dead_tree', at: [27.5, 67.5] }, { type: 'dead_tree', at: [56.5, 46.5] }, { type: 'gum_tree', at: [56.5, 67] }, { type: 'gum_tree', at: [27, 46.5] }, { type: 'shrub', at: [44, 69] }, { type: 'shrub', at: [36, 69] });

  // ---- Rubbish tip: 30 x 28 at (282, 66) ----
  rect('dirt', 282, 66, 30, 28); rect('dirt', 292, 62, 4, 4);
  fences.push(ring('fence_wire', 282, 66, 30, 28, [{ side: 'N', at: 292, name: 'Tip gate' }]));
  if (has('tip_shed')) put('tip_shed', 285, 69, { id: 'tip_shed', roof: '#7f8a8d' });
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) furniture.push({ type: 'rubbish_heap', at: [286 + c * 6 + Math.floor(R() * 2), 76 + r * 6 + Math.floor(R() * 2)] });
  furniture.push({ type: 'skip_bin', at: [296, 70] }, { type: 'skip_bin', at: [300, 70] }, { type: 'skip_bin', at: [304, 70] }, { type: 'skip_bin', at: [290, 90] });
  scatter.push({ type: 'rubbish', count: 40, rect: [283, 67, 28, 26], on: ['dirt'], clearance: 1.0 });
  scatter.push({ type: 'rock', count: 8, rect: [283, 67, 28, 26], on: ['dirt'], clearance: 1.2 });

  // ---- Bushland: dense gums and saltbush along the creek, the north edge and the west edge ----
  scatter.push({ type: 'gum_tree', count: 90, rect: [136, 232, 184, 88], on: ['grass', 'scrub'], clearance: 2.4 });
  scatter.push({ type: 'dead_tree', count: 18, rect: [0, 0, 320, 320], on: ['grass', 'scrub'], clearance: 3 });
  scatter.push({ type: 'gum_tree', count: 80, rect: [0, 0, 20, 320], on: ['grass', 'scrub'], clearance: 2.4 });
  scatter.push({ type: 'gum_tree', count: 60, rect: [300, 0, 20, 320], on: ['grass', 'scrub'], clearance: 2.4 });
  scatter.push({ type: 'gum_tree', count: 40, rect: [20, 0, 280, 8], on: ['grass', 'scrub'], clearance: 2.4 });
  scatter.push({ type: 'shrub', count: 140, rect: [0, 232, 136, 88], on: ['grass', 'scrub'], clearance: 1.6 });
  scatter.push({ type: 'gum_tree', count: 40, rect: [0, 232, 136, 88], on: ['grass', 'scrub'], clearance: 2.4 });
  scatter.push({ type: 'rock', count: 30, rect: [0, 190, 320, 130], on: ['grass', 'scrub', 'dirt'], clearance: 1.8 });
  scatter.push({ type: 'rubbish', count: 16, rect: [20, 20, 280, 170], on: ['grass', 'scrub', 'dirt'], clearance: 1.6 });
  return note.join('');
}
