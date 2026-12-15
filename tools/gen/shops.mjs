/**
 * The town-centre buildings (Milestone 5): pub, servo, chemist, clinic, police, hardware, hall, school and
 * rural supplies. Each is authored with the street on its NORTH side (awning along the top); the map mirrors
 * the ones that stand on the north side of Main Street. Interiors follow the reference sheets (23, 24, 25).
 */
import { Tpl, sign } from './kit.mjs';

const aw = (t, w, color = '#b8b2a0') => {
  t.room('awning', 'Awning', 'verandah', 'concrete', [[0, 0, w, 2]], { outdoor: true });
  t.roof({ kind: 'skillion', rect: [0, 0, w, 2], overhang: 0.25, high: 2.9, low: 2.55, slope: 'N', covers: ['awning'], recolour: false, color });
};
const front = (t, x, y, w, skip = 3, doorName = 'Front door', o = {}) => {
  t.door('N', x, 2, doorName, o);
  const xs = [];
  for (let i = 1; i < w - 1; i++) if (Math.abs(i - x) >= skip - 1 || false) xs.push(i);
  for (const i of xs) if (Math.abs(i - x) > 1) t.t.openings.push({ edge: 'N', at: [i, 2], kind: 'window' });
};
const roof = (t, rect, eave, rise, color, covers, kind = 'gable') => t.roof({ kind, rect, overhang: 0.4, eave, rise, covers, color });

export function shops(add) {
  const warn = [];
  const done = (t) => { if (t.warnings) warn.push(...t.warnings.map((w) => t.t.id + ' ' + w)); add(t); };

  // ---- The Dry Paddock Hotel: 22 x 18 ----
  {
    const t = new Tpl('pub', 'The Dry Paddock Hotel', 22, 18, { ext: 'brick_red', power: true });
    aw(t, 22);
    t.room('bar', 'Public bar', 'pub', 'floorboards', [[0, 2, 14, 10]]);
    t.room('lounge', 'Lounge', 'pub', 'carpet', [[14, 2, 8, 10]]);
    t.room('kitchen', 'Pub kitchen', 'kitchen', 'lino', [[0, 12, 8, 6]]);
    t.room('cellar', 'Cellar store', 'storeroom', 'lino', [[8, 12, 6, 6]]);
    t.room('toilets', 'Toilets', 'bathroom', 'tiles', [[14, 12, 8, 6]]);
    sign('dry_paddock', 'THE DRY PADDOCK', 12, '#7a2e2a', '#f0e6c8');
    t.door('N', 9, 2, 'Front door'); t.door('N', 16, 2, 'Lounge door');
    for (const x of [2, 4, 6, 12, 18, 20]) t.t.openings.push({ edge: 'N', at: [x, 2], kind: 'window' });
    t.opening('W', 14, 5);
    t.connect('bar', 'kitchen', 'Kitchen door', { shift: 4 }); t.connect('bar', 'cellar', 'Cellar door'); t.connect('lounge', 'toilets', 'Toilets door');
    t.door('N', 3, 18, 'Back door', { locked: true });
    t.autoWindows('bar', { every: 3, sides: 'W' }); t.autoWindows('lounge', { every: 3, sides: 'E' });
    t.keepDoors();
    t.furn('pool_table', 9, 4);
    t.row('bar_counter', 1, 9, 2, 4, 0);
    t.row('bottle_shelf', 1, 10, 3, 2, 0, 'N');
    t.row('bar_stool', 1, 8, 8, 1, 0);
    t.furnishRoom('bar', [{ type: 'round_table', wall: 'N', n: 2 }, { type: 'chair', wall: 'C', n: 4, face: ['S', 'W', 'E', 'N'] }]);
    t.furnishRoom('lounge', [{ type: 'round_table', wall: 'C', n: 3 }, { type: 'chair', wall: 'C', n: 6, face: ['S', 'W', 'E', 'N'] }, { type: 'bar_counter', wall: 'S' }]);
    t.furnishRoom('kitchen', [{ type: 'counter', wall: 'N', n: 3 }, { type: 'stove', wall: 'N' }, { type: 'fridge', wall: 'E' }, { type: 'counter_sink', wall: 'N' }, { type: 'dining_table', wall: 'C' }]);
    t.furnishRoom('cellar', [{ type: 'crate_stack', wall: 'N', n: 4 }, { type: 'drum', wall: 'S', n: 4 }, { type: 'crate_stack', wall: 'C', n: 2 }]);
    t.furnishRoom('toilets', [{ type: 'toilet', wall: 'N', n: 2 }, { type: 'vanity', wall: 'S', n: 2 }]);
    t.maybe('chair', 11, 7, 0.5, 'E'); t.maybe('drum', 12, 10, 0.4);
    roof(t, [0, 2, 22, 16], 3.4, 2.3, '#8a3b2e', ['bar', 'lounge', 'kitchen', 'cellar', 'toilets'], 'hip');
    done(t);
  }

  // ---- Brigalow Fuel (servo): 18 x 16 ----
  {
    const t = new Tpl('servo', 'Brigalow Fuel', 18, 16, { ext: 'block_grey', power: true });
    t.room('forecourt', 'Forecourt', 'outdoors', 'concrete', [[0, 0, 18, 6]], { outdoor: true });
    t.room('shop', 'Shop', 'servo', 'tiles', [[0, 6, 18, 6]]);
    t.room('store', 'Storeroom', 'storeroom', 'lino', [[0, 12, 10, 4]]);
    t.room('toilets', 'Toilets', 'bathroom', 'tiles', [[10, 12, 8, 4]]);
    sign('brigalow', 'BRIGALOW FUEL', 10, '#b8453b', '#f6efe0');
    t.door('N', 9, 6, 'Front door');
    for (const x of [2, 4, 6, 12, 14, 16]) t.t.openings.push({ edge: 'N', at: [x, 6], kind: 'window' });
    t.connect('shop', 'store', 'Storeroom door'); t.connect('shop', 'toilets', 'Toilets door');
    t.door('N', 3, 16, 'Back door', { locked: true });
    t.autoWindows('shop', { every: 3, sides: 'EW' });
    t.keepDoors();
    t.furn('fuel_pump', 3, 2); t.furn('fuel_pump', 7, 2); t.furn('fuel_pump', 11, 2); t.furn('fuel_pump', 15, 2);
    t.furn('shop_counter', 12, 7);
    t.furnishRoom('shop', [{ type: 'drink_fridge', wall: 'W', n: 5 }, { type: 'shop_shelf', wall: 'C', n: 4 }, { type: 'shop_shelf', wall: 'S', n: 3 }]);
    t.furnishRoom('store', [{ type: 'crate_stack', wall: 'N', n: 5 }, { type: 'drum', wall: 'S', n: 3 }]);
    t.furnishRoom('toilets', [{ type: 'toilet', wall: 'N' }, { type: 'vanity', wall: 'S' }]);
    t.maybe('drum', 17, 8, 0.4);
    t.t.props.push({ type: 'post', at: [0.15, 5.85] }, { type: 'post', at: [17.85, 5.85] }, { type: 'post', at: [9, 5.85] });
    t.roof({ kind: 'skillion', rect: [0, 0, 18, 6], overhang: 0.3, high: 3.7, low: 3.3, slope: 'N', covers: ['forecourt'], recolour: false, color: '#b8453b' });
    roof(t, [0, 6, 18, 10], 3.2, 0.9, '#b8453b', ['shop', 'store', 'toilets'], 'gable');
    done(t);
  }

  // ---- Carrow Chemist: 12 x 14 ----
  {
    const t = new Tpl('chemist', 'Carrow Chemist', 12, 14, { ext: 'render_white', power: true });
    aw(t, 12, '#a9bfb6');
    t.room('shop', 'Pharmacy', 'pharmacy', 'tiles', [[0, 2, 12, 8]]);
    t.room('dispensary', 'Dispensary', 'pharmacy', 'lino', [[0, 10, 12, 4]]);
    sign('chemist', 'CARROW CHEMIST', 9, '#2f6a52', '#f0f4ee');
    t.door('N', 5, 2, 'Front door');
    for (const x of [1, 2, 3, 7, 8, 9, 10]) t.t.openings.push({ edge: 'N', at: [x, 2], kind: 'window' });
    t.connect('shop', 'dispensary', 'Dispensary door', { locked: true });
    t.door('N', 9, 14, 'Back door', { locked: true });
    t.keepDoors();
    t.furn('shop_counter', 4, 7);
    t.furnishRoom('shop', [{ type: 'pharmacy_shelf', wall: 'C', n: 6 }, { type: 'medical_cabinet', wall: 'W', n: 2 }, { type: 'pharmacy_shelf', wall: 'N', n: 2 }]);
    t.furnishRoom('dispensary', [{ type: 'dispensary_shelf', wall: 'S', n: 3 }, { type: 'medical_cabinet', wall: 'W' }, { type: 'medical_cabinet', wall: 'E' }, { type: 'crate_stack', wall: 'C' }]);
    roof(t, [0, 2, 12, 12], 3.1, 1.1, '#aeb6b4', ['shop', 'dispensary']);
    done(t);
  }

  // ---- Carrow Creek Clinic: 18 x 18 ----
  {
    const t = new Tpl('clinic', 'Carrow Creek Clinic', 18, 18, { ext: 'render_cream', power: true });
    aw(t, 18, '#b4bcb8');
    t.room('waiting', 'Waiting room', 'clinic', 'tiles', [[0, 2, 18, 6]]);
    t.room('treat1', 'Treatment room', 'clinic', 'tiles', [[0, 8, 6, 6]]);
    t.room('treat2', 'Treatment room', 'clinic', 'tiles', [[6, 8, 6, 6]]);
    t.room('treat3', 'Treatment room', 'clinic', 'tiles', [[12, 8, 6, 6]]);
    t.room('store', 'Medical store', 'clinic', 'lino', [[0, 14, 9, 4]]);
    t.room('toilets', 'Toilets', 'bathroom', 'tiles', [[9, 14, 9, 4]]);
    sign('clinic', 'CARROW CREEK CLINIC', 12, '#2f5f7a', '#eef4f6');
    t.door('N', 8, 2, 'Front door');
    for (const x of [1, 3, 5, 11, 13, 15, 16]) t.t.openings.push({ edge: 'N', at: [x, 2], kind: 'window' });
    t.connect('waiting', 'treat1', 'Treatment room door'); t.connect('waiting', 'treat2', 'Treatment room door'); t.connect('waiting', 'treat3', 'Treatment room door');
    t.connect('treat1', 'store', 'Store door', { locked: true }); t.connect('treat3', 'toilets', 'Toilets door');
    t.door('N', 4, 18, 'Back door', { locked: true });
    for (const r of ['treat1', 'treat2', 'treat3']) t.autoWindows(r, { every: 3, sides: 'EW' });
    t.keepDoors();
    t.furn('reception_desk', 11, 4);
    t.furnishRoom('waiting', [{ type: 'waiting_chair', wall: 'W', n: 4 }, { type: 'waiting_chair', wall: 'E', n: 4 }, { type: 'waiting_chair', wall: 'S', n: 4 }, { type: 'filing_cabinet', wall: 'N', n: 2 }]);
    for (const r of ['treat1', 'treat2', 'treat3']) t.furnishRoom(r, [{ type: 'hospital_bed', wall: 'N' }, { type: 'medical_cabinet', wall: 'S' }, { type: 'counter_sink', wall: 'E' }]);
    t.furnishRoom('store', [{ type: 'medical_cabinet', wall: 'N', n: 4 }, { type: 'crate_stack', wall: 'S', n: 3 }]);
    t.furnishRoom('toilets', [{ type: 'toilet', wall: 'N', n: 2 }, { type: 'vanity', wall: 'S', n: 2 }]);
    roof(t, [0, 2, 18, 16], 3.1, 1.4, '#a9b0b2', ['waiting', 'treat1', 'treat2', 'treat3', 'store', 'toilets'], 'hip');
    done(t);
  }

  // ---- Carrow Creek Police: 16 x 16 ----
  {
    const t = new Tpl('police', 'Carrow Creek Police', 16, 16, { ext: 'block_grey', power: true });
    aw(t, 16, '#9aa6b8');
    t.room('office', 'Front office', 'police', 'tiles', [[0, 2, 16, 6]]);
    t.room('cells', 'Cells', 'police', 'tiles', [[0, 8, 8, 8]]);
    t.room('backroom', 'Back room', 'police', 'lino', [[8, 8, 8, 8]]);
    sign('police', 'POLICE', 6, '#2f4a7a', '#f4f4ee', 0.46);
    t.door('N', 7, 2, 'Front door');
    for (const x of [1, 2, 3, 4, 10, 11, 12, 13, 14]) t.t.openings.push({ edge: 'N', at: [x, 2], kind: 'window' });
    t.connect('office', 'cells', 'Cell block door'); t.connect('office', 'backroom', 'Back room door', { locked: true });
    t.door('N', 12, 16, 'Back door', { locked: true });
    t.autoWindows('backroom', { every: 3, sides: 'E' });
    t.keepDoors();
    t.furn('police_counter', 6, 4);
    t.furnishRoom('office', [{ type: 'desk', wall: 'N', n: 3 }, { type: 'chair', wall: 'N', n: 3, face: ['S', 'E'] }, { type: 'filing_cabinet', wall: 'S', n: 3 }, { type: 'bookshelf', wall: 'W' }]);
    t.furn('cell_bars', 0, 11); t.furn('cell_bars', 3, 11);
    t.furnishRoom('cells', [{ type: 'bed_single', wall: 'S', n: 2 }, { type: 'toilet', wall: 'W' }, { type: 'bench', wall: 'E' }]);
    t.furnishRoom('backroom', [{ type: 'locker_bank', wall: 'N', n: 3 }, { type: 'filing_cabinet', wall: 'S', n: 3 }, { type: 'desk', wall: 'C' }, { type: 'workbench', wall: 'E' }]);
    roof(t, [0, 2, 16, 14], 3.1, 1.6, '#3f5a86', ['office', 'cells', 'backroom']);
    done(t);
  }

  // ---- Mulga Hardware: 24 x 18 ----
  {
    const t = new Tpl('hardware', 'Mulga Hardware', 24, 18, { ext: 'brick_brown', power: true });
    aw(t, 24, '#a99a82');
    t.room('shop', 'Hardware shop', 'hardware', 'tiles', [[0, 2, 24, 10]]);
    t.room('store', 'Timber store', 'hardware', 'lino', [[0, 12, 24, 6]]);
    sign('mulga', 'MULGA HARDWARE', 11, '#6a4a2a', '#f3e8cc');
    t.door('N', 11, 2, 'Front door');
    for (const x of [1, 2, 3, 4, 5, 6, 7, 8, 15, 16, 17, 18, 19, 20, 21, 22]) t.t.openings.push({ edge: 'N', at: [x, 2], kind: 'window' });
    t.connect('shop', 'store', 'Store door');
    t.door('N', 20, 18, 'Back door', { locked: true });
    t.autoWindows('shop', { every: 3, sides: 'EW' });
    t.keepDoors();
    t.furn('shop_counter', 12, 3);
    t.furnishRoom('shop', [{ type: 'tool_shelf', wall: 'C', n: 8 }, { type: 'workbench', wall: 'W', n: 2 }, { type: 'paint_stack', wall: 'E', n: 4 }, { type: 'tool_shelf', wall: 'S', n: 4 }]);
    t.furnishRoom('store', [{ type: 'timber_rack', wall: 'S', n: 5 }, { type: 'paint_stack', wall: 'N', n: 4 }, { type: 'crate_stack', wall: 'C', n: 4 }, { type: 'drum', wall: 'E', n: 3 }]);
    t.maybe('drum', 22, 3, 0.5);
    roof(t, [0, 2, 24, 16], 3.1, 1.3, '#9b6a3a', ['shop', 'store']);
    done(t);
  }

  // ---- Soldiers' Memorial Hall: 20 x 16 ----
  {
    const t = new Tpl('hall', "Soldiers' Memorial Hall", 20, 16, { ext: 'hall_green', power: true });
    aw(t, 20, '#8fa384');
    t.room('main', 'Main hall', 'hall', 'floorboards', [[0, 2, 20, 10]]);
    t.room('kitchen', 'Hall kitchen', 'kitchen', 'lino', [[0, 12, 8, 4]]);
    t.room('store', 'Hall store', 'storeroom', 'lino', [[8, 12, 6, 4]]);
    t.room('toilets', 'Toilets', 'bathroom', 'tiles', [[14, 12, 6, 4]]);
    sign('hall', "MEMORIAL HALL", 9, '#3f5a46', '#f0ecd8');
    t.door('N', 9, 2, 'Front door'); t.door('N', 10, 2, 'Front door');
    for (const x of [2, 4, 6, 13, 15, 17]) t.t.openings.push({ edge: 'N', at: [x, 2], kind: 'window' });
    t.connect('main', 'kitchen', 'Kitchen door'); t.connect('main', 'store', 'Store door'); t.connect('main', 'toilets', 'Toilets door');
    t.door('N', 3, 16, 'Back door', { locked: true });
    t.autoWindows('main', { every: 3, sides: 'EW' });
    t.keepDoors();
    t.furn('stage', 0, 5, 'E');
    for (const y of [4, 6, 8]) { t.furn('chair_row', 3, y); t.furn('chair_row', 8, y); t.furn('chair_row', 13, y); }
    t.furn('trestle_table', 4, 10); t.furn('trestle_table', 13, 10);
    t.furnishRoom('kitchen', [{ type: 'counter', wall: 'N', n: 3 }, { type: 'stove', wall: 'N' }, { type: 'fridge', wall: 'E' }, { type: 'counter_sink', wall: 'N' }]);
    t.furnishRoom('store', [{ type: 'crate_stack', wall: 'N', n: 3 }, { type: 'chair_row', wall: 'S', n: 1 }, { type: 'bookshelf', wall: 'E' }]);
    t.furnishRoom('toilets', [{ type: 'toilet', wall: 'N', n: 2 }, { type: 'vanity', wall: 'S', n: 2 }]);
    roof(t, [0, 2, 20, 14], 3.3, 2.2, '#4a6a52', ['main', 'kitchen', 'store', 'toilets'], 'gable');
    done(t);
  }

  // ---- Carrow Creek State School: 40 x 30 ----
  {
    const t = new Tpl('school', 'Carrow Creek State School', 40, 30, { ext: 'school_cream', power: true });
    aw(t, 40, '#9fa9ad');
    t.room('corridor', 'Corridor', 'school', 'lino', [[0, 2, 40, 3]]);
    for (let i = 0; i < 4; i++) t.room('class' + i, 'Classroom', 'school', 'carpet_green', [[i * 10, 5, 10, 10]]);
    t.room('staff', 'Staff room', 'school', 'carpet', [[0, 15, 12, 8]]);
    t.room('library', 'Library', 'school', 'carpet', [[12, 15, 14, 8]]);
    t.room('office', 'School office', 'school', 'lino', [[26, 15, 14, 8]]);
    t.room('toilets', 'Toilets', 'bathroom', 'tiles', [[0, 23, 8, 7]]);
    t.room('store', 'Store room', 'storeroom', 'lino', [[8, 23, 8, 7]]);
    t.room('hall', 'Assembly hall', 'hall', 'floorboards', [[16, 23, 24, 7]]);
    sign('school', 'STATE SCHOOL', 11, '#3a5470', '#f4f0e0');
    t.door('N', 19, 2, 'Front door'); t.door('N', 20, 2, 'Front door');
    for (const x of [2, 4, 7, 9, 12, 14, 25, 27, 30, 32, 35, 37]) t.t.openings.push({ edge: 'N', at: [x, 2], kind: 'window' });
    for (let i = 0; i < 4; i++) t.connect('corridor', 'class' + i, 'Classroom door');
    t.connect('class0', 'staff', 'Staff room door'); t.connect('class1', 'library', 'Library door'); t.connect('class3', 'office', 'Office door');
    t.connect('staff', 'toilets', 'Toilets door'); t.connect('library', 'hall', 'Hall door'); t.connect('toilets', 'store', 'Store door');
    t.door('N', 30, 30, 'Back door', { locked: true });
    for (let i = 0; i < 4; i++) t.autoWindows('class' + i, { every: 3, sides: i === 0 ? 'W' : i === 3 ? 'E' : '' });
    t.autoWindows('library', { every: 3, sides: '' });
    t.keepDoors();
    for (let i = 0; i < 4; i++) {
      t.furnishRoom('class' + i, [{ type: 'blackboard', wall: 'S', face: 'S' }, { type: 'teacher_desk', wall: 'S' }, { type: 'school_desk', wall: 'C', n: 12 }, { type: 'bookshelf', wall: 'E' }]);
    }
    t.furnishRoom('staff', [{ type: 'dining_table', wall: 'C' }, { type: 'chair', wall: 'C', n: 4 }, { type: 'counter', wall: 'N', n: 2 }, { type: 'fridge', wall: 'W' }, { type: 'filing_cabinet', wall: 'S', n: 2 }]);
    t.furnishRoom('library', [{ type: 'bookshelf', wall: 'S', n: 5 }, { type: 'bookshelf', wall: 'W', n: 2 }, { type: 'dining_table', wall: 'C', n: 2 }, { type: 'chair', wall: 'C', n: 6 }]);
    t.furnishRoom('office', [{ type: 'desk', wall: 'N', n: 3 }, { type: 'filing_cabinet', wall: 'E', n: 3 }, { type: 'reception_desk', wall: 'C' }, { type: 'locker_bank', wall: 'S', n: 2 }]);
    t.furnishRoom('toilets', [{ type: 'toilet', wall: 'N', n: 3 }, { type: 'vanity', wall: 'S', n: 3 }]);
    t.furnishRoom('store', [{ type: 'crate_stack', wall: 'N', n: 4 }, { type: 'bookshelf', wall: 'S', n: 2 }]);
    t.furn('stage', 17, 28); t.row('chair_row', 22, 25, 3, 5, 0);
    roof(t, [0, 2, 40, 28], 3.3, 2.0, '#8c9396', ['corridor', 'class0', 'class1', 'class2', 'class3', 'staff', 'library', 'office', 'toilets', 'store', 'hall'], 'hip');
    done(t);
  }

  // ---- Tindall Rural Supplies: 22 x 16 ----
  {
    const t = new Tpl('rural', 'Tindall Rural Supplies', 22, 16, { ext: 'iron_cream', power: true });
    aw(t, 22, '#a8a08a');
    t.room('shop', 'Farm store', 'farmstore', 'lino', [[0, 2, 22, 9]]);
    t.room('yard', 'Feed shed', 'farmstore', 'lino', [[0, 11, 22, 5]]);
    sign('rural', 'TINDALL RURAL SUPPLIES', 14, '#4a5a2a', '#f4eed4', 0.34);
    t.door('N', 10, 2, 'Front door');
    for (const x of [1, 2, 3, 4, 6, 14, 16, 17, 18, 20]) t.t.openings.push({ edge: 'N', at: [x, 2], kind: 'window' });
    t.connect('shop', 'yard', 'Feed shed door');
    t.door('N', 19, 16, 'Back door', { locked: true });
    t.autoWindows('shop', { every: 3, sides: 'EW' });
    t.keepDoors();
    t.furn('shop_counter', 11, 3);
    t.furnishRoom('shop', [{ type: 'tool_shelf', wall: 'C', n: 6 }, { type: 'drum', wall: 'W', n: 4 }, { type: 'shop_shelf', wall: 'S', n: 3 }, { type: 'timber_rack', wall: 'E', n: 2 }]);
    t.furnishRoom('yard', [{ type: 'hay_bale', wall: 'N', n: 6 }, { type: 'crate_stack', wall: 'S', n: 5 }, { type: 'drum', wall: 'E', n: 3 }]);
    roof(t, [0, 2, 22, 14], 3.0, 1.2, '#7a8a5a', ['shop', 'yard']);
    done(t);
  }
  return warn;
}
