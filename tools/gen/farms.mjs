/**
 * Templates for the farms and outskirts (Milestone 5, Phase E): a second farmhouse, the farm shed, the rail
 * siding shed, the grain office, three caravans, the caravan park's office and amenities, the footy clubrooms,
 * and the tip shed. Authored like the others (see kit.mjs); every one faces south unless the map mirrors it.
 */
import { Tpl } from './kit.mjs';
import { SPEC, ROOM } from './houses.mjs';

const roof = (t, rect, eave, rise, color, covers, kind = 'gable', extra = {}) => t.roof({ kind, rect, overhang: 0.4, eave, rise, covers, color, ...extra });
const windowsAlong = (t, edge, x, y, n, skip = []) => t.windows(edge, x, y, n, skip);

export function farms(add) {
  const warn = [];
  const done = (t) => { if (t.warnings) warn.push(...t.warnings.map((w) => t.t.id + ' ' + w)); add(t); };

  // ---- A second farmhouse: 15 x 12, three bedrooms, deep verandah on the south side ----
  {
    const t = new Tpl('farmhouse_b', 'Farmhouse', 15, 12, { ext: 'weatherboard', int: 'plaster', power: false });
    const rooms = { kitchen: [0, 0, 5, 5], lounge: [5, 0, 6, 5], bath: [11, 0, 4, 5], bed1: [0, 5, 5, 5], hall: [5, 5, 2, 5], bed2: [7, 5, 4, 5], bed3: [11, 5, 4, 5] };
    const info = { ...ROOM, bed3: ['Spare room', 'bedroom', 'floorboards', 'bed_small'], bed2: ['Bedroom', 'bedroom', 'carpet', 'bed_small'] };
    for (const [rid, rect] of Object.entries(rooms)) { const [n, type, floor] = info[rid]; t.room(rid, n, type, floor, [rect]); }
    t.room('verandah', 'Verandah', 'verandah', 'deck', [[0, 10, 15, 2]], { outdoor: true });
    t.connect('kitchen', 'lounge', 'Lounge room door'); t.connect('lounge', 'hall', 'Hall door'); t.connect('lounge', 'bath', 'Bathroom door');
    t.connect('hall', 'bed1', 'Main bedroom door'); t.connect('hall', 'bed2', 'Bedroom door'); t.connect('bed2', 'bed3', 'Spare room door');
    t.door('N', 6, 10, 'Front door');
    t.door('N', 2, 0, 'Back door');
    for (const rid of ['kitchen', 'lounge', 'bath', 'bed1', 'bed2', 'bed3']) t.autoWindows(rid, { every: 2 });
    t.keepDoors();
    for (const rid of Object.keys(rooms)) t.furnishRoom(rid, SPEC[info[rid][3]]);
    t.t.optional.push({ type: 'rug', at: [6, 1], chance: 0.5 });
    t.t.props.push({ type: 'post', at: [0.1, 11.9] }, { type: 'post', at: [14.9, 11.9] }, { type: 'post', at: [4.6, 11.9] }, { type: 'post', at: [9.6, 11.9] });
    roof(t, [0, 0, 15, 10], 2.7, 1.8, '#8a8f92', Object.keys(rooms), 'hip');
    t.roof({ kind: 'skillion', rect: [0, 10, 15, 2], overhang: 0.25, high: 2.62, low: 2.32, slope: 'S', covers: ['verandah'], color: '#8a8f92' });
    done(t);
  }

  // ---- Farm shed: 12 x 8, iron, a tractor, hay, a bench, tool shelving and drums ----
  {
    const t = new Tpl('farm_shed', 'Farm shed', 12, 8, { ext: 'iron_cream', int: 'iron', power: false });
    t.room('shed', 'Farm shed', 'farm', 'concrete', [[0, 0, 12, 8]]);
    t.door('N', 5, 8, 'Shed door'); t.door('N', 6, 8, 'Shed door');
    t.door('W', 0, 3, 'Side door');
    windowsAlong(t, 'N', 1, 0, 10, [0, 9]);
    windowsAlong(t, 'W', 12, 1, 2);
    t.keep(4, 5, 4, 3); t.keep(0, 3, 3, 1);
    t.furn('workbench', 1, 0); t.furn('tool_shelf', 3, 0); t.furn('tool_shelf', 5, 0);
    t.furn('tractor', 8, 1, 'S');
    t.furn('drum', 11, 4); t.furn('drum', 11, 5); t.furn('drum', 11, 6);
    t.furn('hay_bale', 0, 6); t.furn('hay_bale', 1, 6); t.furn('hay_bale', 0, 7); t.furn('hay_bale', 1, 7);
    t.furn('shelf', 11, 0);
    t.maybe('drum', 9, 5, 0.5); t.maybe('hay_bale', 2, 7, 0.5); t.maybe('crate_stack', 8, 6, 0.4);
    roof(t, [0, 0, 12, 8], 2.6, 0.9, '#7f8a8d', ['shed'], 'gable', { axis: 'x', overhang: 0.25 });
    done(t);
  }

  // ---- Rail siding shed: 22 x 10, loading doors face the line to the north ----
  {
    const t = new Tpl('siding_shed', 'Rail siding shed', 22, 10, { ext: 'iron_green', int: 'iron', power: false });
    t.room('shed', 'Siding shed', 'shed', 'concrete', [[0, 0, 22, 10]]);
    t.door('N', 10, 0, 'Loading door'); t.door('N', 11, 0, 'Loading door');
    t.door('W', 22, 5, 'Side door', { locked: true }); t.door('W', 0, 5, 'Back door');
    windowsAlong(t, 'N', 2, 0, 5); windowsAlong(t, 'N', 14, 0, 6, [0]);
    t.keep(9, 1, 4, 3);
    t.row('crate_stack', 1, 8, 8, 1, 0); t.row('crate_stack', 12, 8, 8, 1, 0);
    t.furn('workbench', 1, 1); t.furn('shelf', 4, 1); t.furn('shelf', 5, 1); t.furn('shelf', 6, 1);
    t.row('drum', 20, 1, 3, 0, 1);
    t.furn('timber_rack', 15, 1); t.furn('timber_rack', 17, 1);
    t.furn('hay_bale', 15, 5); t.furn('hay_bale', 16, 5); t.furn('hay_bale', 17, 5); t.furn('hay_bale', 16, 6);
    t.maybe('drum', 3, 5, 0.5); t.maybe('crate_stack', 6, 5, 0.5);
    roof(t, [0, 0, 22, 10], 2.9, 1.1, '#5f7a64', ['shed'], 'gable', { axis: 'x', overhang: 0.3 });
    done(t);
  }

  // ---- Grain office at the silos: 8 x 6 ----
  {
    const t = new Tpl('grain_office', 'Silo office', 8, 6, { ext: 'iron_cream', int: 'iron', power: false });
    t.room('office', 'Weighbridge office', 'silo', 'lino', [[0, 0, 8, 6]]);
    t.door('N', 3, 6, 'Office door'); t.door('W', 8, 3, 'Back door', { locked: true });
    windowsAlong(t, 'N', 1, 6, 1); windowsAlong(t, 'N', 5, 6, 2); windowsAlong(t, 'N', 2, 0, 4); windowsAlong(t, 'W', 0, 2, 2);
    t.keep(3, 4, 2, 2);
    t.furn('desk', 1, 0); t.furn('chair', 1, 1, 'N'); t.furn('filing_cabinet', 3, 0); t.furn('filing_cabinet', 4, 0);
    t.furn('shelf', 7, 0); t.furn('bench', 5, 0); t.furn('crate_stack', 7, 5); t.furn('drum', 0, 5);
    t.maybe('chair', 2, 3, 0.4); t.maybe('hay_bale', 6, 3, 0.5);
    roof(t, [0, 0, 8, 6], 2.7, 0.9, '#7f8a8d', ['office'], 'gable', { axis: 'x', overhang: 0.25 });
    done(t);
  }

  // ---- Caravans: 4 x 8, door on the west side. Three paint jobs, one layout each. ----
  for (const [key, ext, name, layout] of [['a', 'caravan_cream', 'Caravan', 0], ['b', 'caravan_sage', 'Caravan', 1], ['c', 'caravan_sand', 'Caravan', 2]]) {
    const t = new Tpl('caravan_' + key, name, 4, 8, { ext, int: 'plaster_low', power: false });
    t.room('van', 'Caravan', 'caravan', 'lino', [[0, 0, 4, 8]]);
    t.t.openings.push({ edge: 'W', at: [0, 5], kind: 'door', hinge: 'start', name: 'Caravan door' });
    t.t.openings.push({ edge: 'W', at: [4, 2], kind: 'window' }, { edge: 'W', at: [4, 6], kind: 'window' }, { edge: 'W', at: [0, 1], kind: 'window' }, { edge: 'N', at: [1, 0], kind: 'window' }, { edge: 'N', at: [2, 8], kind: 'window' });
    t.keep(0, 4, 2, 3);
    if (layout === 1) { t.furn('bed_double', 2, 0); t.furn('wardrobe', 0, 0, 'S'); } else { t.furn('caravan_bunk', 3, 0); t.furn('caravan_bunk', 2, 0); t.furn('wardrobe', 0, 0, 'S'); }
    t.furn('counter', 3, 3); t.furn('counter_sink', 3, 4); t.furn('fridge', 3, 5); t.furn('stove', 3, 6);
    t.furn('dining_table', 0, 7, 'S'); t.furn('chair', 2, 7, 'S');
    t.maybe('chair', 1, 2, 0.5);
    roof(t, [0, 0, 4, 8], 2.4, 0.4, '#d8d8d2', ['van'], 'gable', { axis: 'y', overhang: 0.15, recolour: false });
    done(t);
  }

  // ---- Caravan park office: 8 x 7 and amenities: 10 x 6 ----
  {
    const t = new Tpl('park_office', 'Park office', 8, 7, { ext: 'wb_green', int: 'plaster', power: false });
    t.room('office', 'Park office', 'caravan', 'lino', [[0, 0, 8, 7]]);
    t.door('N', 3, 7, 'Front door'); t.door('N', 6, 0, 'Back door', { locked: true });
    t.windows('N', 1, 7, 1); t.windows('N', 5, 7, 2); t.windows('W', 0, 3, 2); t.windows('N', 2, 0, 3);
    t.keep(3, 5, 2, 2);
    t.furn('reception_desk', 1, 3); t.furn('chair', 1, 2, 'N');
    t.furn('shelf', 0, 0); t.furn('shelf', 1, 0); t.furn('filing_cabinet', 6, 2); t.furn('counter', 7, 2);
    t.furn('fridge', 7, 0); t.furn('chair_row', 2, 0);
    roof(t, [0, 0, 8, 7], 2.6, 1.1, '#6a7d8c', ['office'], 'hip');
    done(t);
  }
  {
    const t = new Tpl('amenities', 'Amenities block', 10, 6, { ext: 'block_grey', int: 'plaster', power: false });
    t.room('showers', 'Showers and toilets', 'bathroom', 'tiles', [[0, 0, 6, 6]]);
    t.room('laundry', 'Laundry', 'laundry', 'tiles', [[6, 0, 4, 6]]);
    t.door('N', 2, 6, 'Amenities door'); t.door('N', 8, 6, 'Laundry door');
    t.t.openings.push({ edge: 'N', at: [4, 6], kind: 'window' }, { edge: 'N', at: [0, 0], kind: 'window' }, { edge: 'N', at: [3, 0], kind: 'window' }, { edge: 'N', at: [8, 0], kind: 'window' });
    t.keep(2, 4, 1, 2); t.keep(8, 4, 1, 2);
    t.row('toilet', 0, 0, 3, 1, 0); t.row('vanity', 3, 0, 3, 1, 0); t.furn('bath', 4, 5, 'S', { free: false });
    t.row('washing_machine', 6, 0, 4, 1, 0); t.furn('laundry_trough', 9, 2);
    roof(t, [0, 0, 10, 6], 2.6, 0.8, '#8a8f92', ['showers', 'laundry'], 'gable', { axis: 'x' });
    done(t);
  }

  // ---- Footy clubrooms: 16 x 9 ----
  {
    const t = new Tpl('clubrooms', 'Footy clubrooms', 16, 9, { ext: 'brick_cream', int: 'plaster', power: true });
    t.room('club', 'Clubroom', 'clubrooms', 'lino', [[0, 0, 10, 6]]);
    t.room('canteen', 'Canteen', 'clubrooms', 'lino', [[10, 0, 6, 6]]);
    t.room('change', 'Change rooms', 'clubrooms', 'tiles', [[0, 6, 10, 3]]);
    t.room('toilets', 'Toilets', 'bathroom', 'tiles', [[10, 6, 6, 3]]);
    t.door('N', 4, 6, 'Front door'); t.door('N', 5, 6, 'Front door'); t.door('N', 14, 0, 'Back door', { locked: true });
    t.connect('club', 'canteen', 'Canteen door'); t.connect('club', 'change', 'Change room door'); t.connect('canteen', 'toilets', 'Toilets door');
    t.autoWindows('club', { every: 2 }); t.autoWindows('canteen', { every: 2 });
    t.keepDoors();
    t.furnishRoom('club', [{ type: 'bar_counter', wall: 'N' }, { type: 'round_table', wall: 'C', n: 3 }, { type: 'chair', wall: 'C', n: 4 }, { type: 'trestle_table', wall: 'S' }]);
    t.furnishRoom('canteen', [{ type: 'counter', wall: 'N', n: 3 }, { type: 'fridge', wall: 'E' }, { type: 'stove', wall: 'E' }, { type: 'counter_sink', wall: 'N' }, { type: 'pantry', wall: 'S' }]);
    t.furnishRoom('change', [{ type: 'locker_bank', wall: 'S', n: 3 }, { type: 'bench', wall: 'N', n: 2 }]);
    t.furnishRoom('toilets', [{ type: 'toilet', wall: 'S', n: 2 }, { type: 'vanity', wall: 'S', n: 2 }]);
    roof(t, [0, 0, 16, 9], 2.9, 1.1, '#9a4a3a', ['club', 'canteen', 'change', 'toilets'], 'gable', { axis: 'x' });
    done(t);
  }

  // ---- Tip shed: 6 x 5 ----
  {
    const t = new Tpl('tip_shed', 'Tip shed', 6, 5, { ext: 'iron', int: 'iron', power: false });
    t.room('shed', 'Tip shed', 'tip', 'concrete', [[0, 0, 6, 5]]);
    t.door('N', 2, 5, 'Shed door'); t.windows('N', 4, 5, 1); t.windows('N', 1, 0, 3);
    t.keep(2, 3, 1, 2);
    t.furn('workbench', 0, 0); t.furn('shelf', 3, 0); t.furn('shelf', 4, 0); t.furn('drum', 5, 3); t.furn('crate_stack', 5, 4); t.furn('hay_bale', 0, 4);
    roof(t, [0, 0, 6, 5], 2.5, 0.8, '#7f8a8d', ['shed'], 'gable', { axis: 'x', overhang: 0.25 });
    done(t);
  }
  return warn;
}
