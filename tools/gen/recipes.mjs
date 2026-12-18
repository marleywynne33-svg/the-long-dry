/**
 * New furniture recipes for the town (Milestone 5): shops, pub, police, clinic, school, hall, servo,
 * farm, and outdoor scenery. Merged into data/furniture.json; existing recipes are never changed.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { box, cyl, faceRect, faceLine, faceText, topRect, recipe, lcg, round, STOCK } from './kit.mjs';

const PATH = new URL('../../data/furniture.json', import.meta.url);
const file = JSON.parse(readFileSync(PATH, 'utf8'));
const T = {};

/** A shelf unit along u: frame, boards, and rows of products on the front face. `fill` 0..1 is how stocked. */
function shelf(name, len, h, frame, board, fill, palette, container, seed, extra = {}) {
  const r = lcg(seed);
  const parts = [box(0.04, 0.12, 0, len - 0.04, 0.88, 0.1, frame), box(0.04, 0.12, 0.1, len - 0.04, 0.2, h, frame), box(0.04, 0.12, 0.1, 0.1, 0.88, h, frame), box(len - 0.1, 0.12, 0.1, len - 0.04, 0.88, h, frame)];
  const rows = Math.max(3, Math.round(h / 0.42));
  for (let k = 0; k < rows; k++) {
    const z0 = 0.18 + k * ((h - 0.3) / rows);
    // Each row of products is painted with the board it stands on, so the boards above never cover it.
    const decals = [];
    let a = 0.14;
    while (a < len - 0.2) {
      const wdt = r.range(0.1, 0.24), ht = r.range(0.18, 0.3);
      if (r() < fill) {
        // On both long faces, so the stock shows from the camera whichever way the shelf is turned.
        const col = r.pick(palette), a1 = Math.min(len - 0.13, a + wdt);
        decals.push(faceRect('front', a, z0 + 0.01, a1, z0 + ht, col), faceRect('back', a, z0 + 0.01, a1, z0 + ht, col));
      }
      a += wdt + 0.03;
    }
    parts.push(box(0.1, 0.12, z0 - 0.04, len - 0.1, 0.88, z0, board, decals));
  }
  return recipe(name, [len, 1], parts, { container, collide: [0.04, 0.1, len - 0.04, 0.9], ...extra });
}
T.shop_shelf = shelf('Shop shelves', 2, 1.7, '#4a4f53', '#8c9296', 0.92, STOCK, 'aisle', 'shop_shelf', { emptyVariant: 'shop_shelf_bare' });
T.shop_shelf_bare = shelf('Shop shelves', 2, 1.7, '#4a4f53', '#8c9296', 0.1, STOCK, 'aisle', 'shop_shelf_bare');
T.tool_shelf = shelf('Tool shelving', 2, 1.8, '#454a4d', '#7d8488', 0.88, ['#c0392b', '#7d8488', '#b87333', '#2f6f9f', '#3a3d40', '#d9b13a'], 'aisle', 'tool_shelf', { emptyVariant: 'tool_shelf_bare' });
T.tool_shelf_bare = shelf('Tool shelving', 2, 1.8, '#454a4d', '#7d8488', 0.1, ['#7d8488', '#3a3d40'], 'aisle', 'tool_shelf_bare');
T.pharmacy_shelf = shelf('Medicine shelves', 2, 1.7, '#59636a', '#b9c4c9', 0.9, ['#e8e2cc', '#c0392b', '#3f7f4a', '#9fc3d6', '#f0ece0', '#d9b13a'], 'aisle', 'pharmacy_shelf', { emptyVariant: 'pharmacy_shelf_bare' });
T.pharmacy_shelf_bare = shelf('Medicine shelves', 2, 1.7, '#59636a', '#b9c4c9', 0.1, ['#e8e2cc', '#9fc3d6'], 'aisle', 'pharmacy_shelf_bare');
T.dispensary_shelf = shelf('Dispensary shelves', 2, 1.9, '#6a7276', '#c7cfd2', 0.95, ['#f0ece0', '#9fc3d6', '#e8e2cc'], 'cabinet', 'dispensary_shelf', { emptyVariant: 'dispensary_shelf_bare' });
T.dispensary_shelf_bare = shelf('Dispensary shelves', 2, 1.9, '#6a7276', '#c7cfd2', 0.1, ['#f0ece0'], 'cabinet', 'dispensary_shelf_bare');
T.bottle_shelf = shelf('Bottle shelves', 2, 1.9, '#5a4129', '#7a5534', 0.9, ['#3f7f4a', '#a8742a', '#e8e2cc', '#8c2f2a', '#2f4f7f', '#d9b13a'], 'shelf', 'bottle_shelf', { emptyVariant: 'bottle_shelf_bare' });
T.bottle_shelf_bare = shelf('Bottle shelves', 2, 1.9, '#5a4129', '#7a5534', 0.12, ['#3f7f4a', '#a8742a'], 'shelf', 'bottle_shelf_bare');

T.drink_fridge = recipe('Drinks fridge', [1, 1], [box(0.06, 0.08, 0, 0.94, 0.78, 1.95, '#dfe3e5', [
  faceRect('front', 0.1, 0.15, 0.9, 1.85, '#7e9aa5'),
  ...Array.from({ length: 8 }, (_, i) => faceRect('front', 0.14 + (i % 4) * 0.2, 0.25 + Math.floor(i / 4) * 0.7, 0.26 + (i % 4) * 0.2, 0.62 + Math.floor(i / 4) * 0.7, STOCK[(i * 3) % STOCK.length])),
  faceLine('front', [0.5, 0.15], [0.5, 1.85], '#cfd5d8', 1.2),
  faceRect('right', 0.1, 1.0, 0.6, 1.9, '#c6ccce')])], { container: 'display_fridge', collide: [0.06, 0.08, 0.94, 0.78], emptyVariant: 'drink_fridge_bare' });
T.drink_fridge_bare = recipe('Drinks fridge', [1, 1], [box(0.06, 0.08, 0, 0.94, 0.78, 1.95, '#dfe3e5', [faceRect('front', 0.1, 0.15, 0.9, 1.85, '#7e9aa5'), faceLine('front', [0.5, 0.15], [0.5, 1.85], '#cfd5d8', 1.2), faceRect('front', 0.16, 0.25, 0.28, 0.6, '#c0392b'), faceRect('right', 0.1, 1.0, 0.6, 1.9, '#c6ccce')])], { container: 'display_fridge', collide: [0.06, 0.08, 0.94, 0.78] });

T.checkout = recipe('Checkout', [2, 1], [
  box(0.05, 0.12, 0, 1.95, 0.88, 0.95, '#2f4a3f', [faceRect('front', 0.1, 0.1, 1.9, 0.85, '#3a5a4d')]),
  box(0.05, 0.12, 0.95, 1.95, 0.88, 1.0, '#e8e2d0'),
  box(0.2, 0.3, 1.0, 1.1, 0.7, 1.03, '#2a2d2f'),
  box(1.35, 0.25, 1.0, 1.75, 0.65, 1.22, '#b9bfc2', [faceRect('front', 1.42, 1.05, 1.68, 1.15, '#2a2d2f')])], { container: 'till', collide: [0.05, 0.12, 1.95, 0.88] });
T.shop_counter = recipe('Counter', [3, 1], [
  box(0.05, 0.15, 0, 2.95, 0.85, 0.98, '#8a6a46', [faceRect('front', 0.1, 0.12, 2.9, 0.9, '#6f5236')]),
  box(0.05, 0.15, 0.98, 2.95, 0.85, 1.03, '#e8e2d0'),
  box(2.0, 0.3, 1.03, 2.5, 0.7, 1.22, '#b9bfc2')], { container: 'cupboard', collide: [0.05, 0.15, 2.95, 0.85] });
T.reception_desk = recipe('Reception desk', [3, 1], [
  box(0.05, 0.15, 0, 2.95, 0.85, 1.0, '#7c8a90', [faceRect('front', 0.1, 0.12, 2.9, 0.9, '#6a777d')]),
  box(0.05, 0.15, 1.0, 2.95, 0.85, 1.05, '#e8e2d0'), box(0.3, 0.3, 1.05, 0.9, 0.6, 1.4, '#2a2d2f')], { container: 'cupboard', collide: [0.05, 0.15, 2.95, 0.85] });
T.police_counter = recipe('Front counter', [4, 1], [
  box(0.05, 0.15, 0, 3.95, 0.85, 1.05, '#33415c', [faceRect('front', 0.1, 0.12, 3.9, 0.9, '#2a3550')]),
  box(0.05, 0.15, 1.05, 3.95, 0.85, 1.1, '#e8e2d0'), box(0.4, 0.3, 1.1, 0.9, 0.6, 1.38, '#2a2d2f')], { container: 'cupboard', collide: [0.05, 0.15, 3.95, 0.85] });
T.crate_stack = recipe('Crates', [1, 1], [
  box(0.1, 0.1, 0, 0.9, 0.9, 0.5, '#a8854f', [faceLine('front', [0.1, 0.25], [0.9, 0.25], '#7d6139', 1.2), faceLine('front', [0.5, 0.0], [0.5, 0.5], '#7d6139', 1.2)]),
  box(0.15, 0.15, 0.5, 0.85, 0.85, 0.95, '#b79360', [faceLine('front', [0.15, 0.72], [0.85, 0.72], '#7d6139', 1.2)])], { container: 'crate', collide: [0.1, 0.1, 0.9, 0.9] });
T.timber_rack = recipe('Timber rack', [2, 1], [
  box(0.05, 0.15, 0, 0.12, 0.85, 1.7, '#5a5a5a'), box(1.88, 0.15, 0, 1.95, 0.85, 1.7, '#5a5a5a'), box(0.12, 0.15, 0.4, 1.88, 0.85, 0.46, '#5a5a5a'), box(0.12, 0.15, 0.9, 1.88, 0.85, 0.96, '#5a5a5a'),
  box(0.14, 0.2, 0.46, 1.86, 0.8, 0.88, '#d1b27a', [faceLine('front', [0.2, 0.66], [1.8, 0.66], '#a98a55', 1), faceLine('front', [0.2, 0.54], [1.8, 0.54], '#a98a55', 1)]),
  box(0.14, 0.2, 0.96, 1.86, 0.8, 1.38, '#c4a064', [faceLine('front', [0.2, 1.2], [1.8, 1.2], '#9a7c48', 1)])], { container: 'rack', collide: [0.05, 0.15, 1.95, 0.85] });
T.paint_stack = recipe('Paint tins', [1, 1], [cyl(0.32, 0.35, 0.2, 0, 0.3, '#c0392b'), cyl(0.68, 0.4, 0.2, 0, 0.3, '#2f6f9f'), cyl(0.5, 0.65, 0.2, 0, 0.3, '#d9b13a'), cyl(0.5, 0.4, 0.2, 0.3, 0.6, '#e8e2cc'), cyl(0.5, 0.4, 0.17, 0.6, 0.62, '#b9bfc2')], { container: 'drum', collide: [0.15, 0.15, 0.85, 0.85] });

// Pub.
T.bar_counter = recipe('Bar', [4, 1], [
  box(0.05, 0.1, 0, 3.95, 0.7, 1.05, '#4a3022', [faceRect('front', 0.1, 0.1, 3.9, 0.95, '#3a2418'), faceLine('front', [0.1, 0.3], [3.9, 0.3], '#7a5a3a', 1.5)]),
  box(0.0, 0.05, 1.05, 4.0, 0.75, 1.1, '#6b4a30'), box(0.0, 0.76, 0.35, 4.0, 0.82, 0.4, '#c9b27a')], { container: 'cupboard', collide: [0.0, 0.05, 4.0, 0.82] });
T.bar_stool = recipe('Bar stool', [1, 1], [cyl(0.5, 0.5, 0.05, 0, 0.62, '#2a2d2f'), cyl(0.5, 0.5, 0.2, 0.62, 0.7, '#8c2f2a')], { collide: [0.3, 0.3, 0.7, 0.7] });
T.pool_table = recipe('Pool table', [3, 2], [
  box(0.1, 0.1, 0.0, 0.3, 0.3, 0.7, '#2e1d14'), box(2.7, 0.1, 0.0, 2.9, 0.3, 0.7, '#2e1d14'), box(0.1, 1.7, 0.0, 0.3, 1.9, 0.7, '#2e1d14'), box(2.7, 1.7, 0.0, 2.9, 1.9, 0.7, '#2e1d14'),
  box(0.05, 0.05, 0.7, 2.95, 1.95, 0.9, '#3a2418', [topRect(0.2, 0.2, 2.8, 1.8, 0.9, '#2f8a55'), topRect(1.2, 0.8, 1.32, 0.92, 0.91, '#e8e2cc'), topRect(2.0, 0.9, 2.12, 1.02, 0.91, '#c0392b'), topRect(2.14, 0.9, 2.26, 1.02, 0.91, '#d9b13a'), topRect(2.08, 1.02, 2.2, 1.14, 0.91, '#2a2d2f')])], { collide: [0.05, 0.05, 2.95, 1.95] });
T.round_table = recipe('Pub table', [1, 1], [cyl(0.5, 0.5, 0.06, 0, 0.7, '#4a3022'), cyl(0.5, 0.5, 0.4, 0.7, 0.75, '#6b4a30')], { collide: [0.15, 0.15, 0.85, 0.85] });

// Police and offices.
T.filing_cabinet = recipe('Filing cabinet', [1, 1], [box(0.15, 0.2, 0, 0.85, 0.75, 1.3, '#6f777b', [faceLine('front', [0.15, 0.43], [0.85, 0.43], '#4d5356', 1.2), faceLine('front', [0.15, 0.86], [0.85, 0.86], '#4d5356', 1.2), faceRect('front', 0.42, 0.28, 0.58, 0.33, '#c9cfd2'), faceRect('front', 0.42, 0.7, 0.58, 0.75, '#c9cfd2'), faceRect('front', 0.42, 1.12, 0.58, 1.17, '#c9cfd2')])], { container: 'locker', collide: [0.15, 0.2, 0.85, 0.75] });
T.locker_bank = recipe('Lockers', [2, 1], [box(0.05, 0.15, 0, 1.95, 0.8, 1.85, '#5a6e7c', [faceLine('front', [0.5, 0.05], [0.5, 1.8], '#3c4b56', 1.3), faceLine('front', [1.0, 0.05], [1.0, 1.8], '#3c4b56', 1.3), faceLine('front', [1.5, 0.05], [1.5, 1.8], '#3c4b56', 1.3), faceRect('front', 0.38, 1.0, 0.43, 1.1, '#c9cfd2'), faceRect('front', 0.88, 1.0, 0.93, 1.1, '#c9cfd2'), faceRect('front', 1.38, 1.0, 1.43, 1.1, '#c9cfd2'), faceRect('front', 1.88, 1.0, 1.93, 1.1, '#c9cfd2')])], { container: 'locker', collide: [0.05, 0.15, 1.95, 0.8] });
T.cell_bars = recipe('Cell bars', [3, 1], [box(0.0, 0.42, 0.0, 3.0, 0.5, 0.06, '#3a3d40'), box(0.0, 0.42, 2.2, 3.0, 0.5, 2.26, '#3a3d40'), ...Array.from({ length: 13 }, (_, i) => box(0.04 + i * 0.24, 0.43, 0.06, 0.1 + i * 0.24, 0.49, 2.2, '#4a4e52'))], { collide: [0.0, 0.4, 3.0, 0.52] });

// Clinic.
T.hospital_bed = recipe('Treatment bed', [1, 2], [
  box(0.1, 0.1, 0.0, 0.9, 1.9, 0.12, '#8a9296'), box(0.1, 0.1, 0.12, 0.9, 1.9, 0.5, '#cfd8dc'), box(0.12, 0.15, 0.5, 0.88, 1.2, 0.6, '#9fc3d6'), box(0.12, 0.12, 0.5, 0.88, 0.42, 0.7, '#e8e2cc'), box(0.1, 1.9, 0.12, 0.9, 1.96, 0.9, '#8a9296')], { collide: [0.1, 0.1, 0.9, 1.96] });
T.medical_cabinet = recipe('Medicine cabinet', [1, 1], [box(0.15, 0.2, 0, 0.85, 0.75, 1.7, '#e4e6e0', [faceRect('front', 0.18, 0.3, 0.82, 1.55, '#d3d6cf'), faceRect('front', 0.45, 1.0, 0.55, 1.3, '#b5392f'), faceRect('front', 0.38, 1.08, 0.62, 1.2, '#b5392f'), faceLine('front', [0.5, 0.3], [0.5, 1.55], '#b4b8b0', 1.2)])], { container: 'cabinet', collide: [0.15, 0.2, 0.85, 0.75] });
T.waiting_chair = recipe('Waiting chair', [1, 1], [box(0.2, 0.2, 0.0, 0.26, 0.26, 0.42, '#3a4a50'), box(0.74, 0.2, 0.0, 0.8, 0.26, 0.42, '#3a4a50'), box(0.2, 0.7, 0.0, 0.26, 0.76, 0.42, '#3a4a50'), box(0.74, 0.7, 0.0, 0.8, 0.76, 0.42, '#3a4a50'), box(0.18, 0.18, 0.42, 0.82, 0.8, 0.5, '#2f6f7f'), box(0.18, 0.16, 0.5, 0.82, 0.24, 0.95, '#2f6f7f')], { collide: [0.18, 0.16, 0.82, 0.8] });

// School and hall.
T.school_desk = recipe('School desk', [1, 1], [box(0.15, 0.12, 0.0, 0.2, 0.17, 0.7, '#7d8488'), box(0.8, 0.12, 0.0, 0.85, 0.17, 0.7, '#7d8488'), box(0.1, 0.1, 0.7, 0.9, 0.6, 0.76, '#b98f5a'), box(0.3, 0.68, 0.0, 0.7, 0.9, 0.42, '#3f6a8a')], { container: 'drawer', collide: [0.1, 0.1, 0.9, 0.92] });
T.teacher_desk = recipe('Teacher\'s desk', [2, 1], [box(0.1, 0.15, 0.0, 1.9, 0.85, 0.74, '#8a6a46', [faceRect('front', 0.14, 0.1, 0.9, 0.7, '#6f5236'), faceRect('front', 1.1, 0.1, 1.86, 0.7, '#6f5236')]), box(0.1, 0.15, 0.74, 1.9, 0.85, 0.78, '#a58259')], { container: 'drawer', collide: [0.1, 0.15, 1.9, 0.85] });
T.blackboard = recipe('Blackboard', [3, 1], [box(0.1, 0.02, 0.85, 2.9, 0.1, 2.05, '#2d4a3a', [faceRect('front', 0.15, 0.9, 2.85, 2.0, '#35563f'), faceLine('front', [0.4, 1.7], [1.6, 1.7], '#e8e2cc', 1.4), faceLine('front', [0.4, 1.45], [1.2, 1.45], '#e8e2cc', 1.4)]), box(0.1, 0.0, 0.8, 2.9, 0.12, 0.85, '#7a5534')], { solid: false });
T.stage = recipe('Stage', [4, 2], [box(0.0, 0.0, 0.0, 4.0, 2.0, 0.7, '#6f4a2c', [faceRect('front', 0.05, 0.05, 3.95, 0.65, '#5a3b22'), faceLine('front', [0.0, 0.7], [4.0, 0.7], '#8a6440', 2)]), box(0.0, 0.0, 0.7, 4.0, 2.0, 0.74, '#9a7448')], { collide: [0.0, 0.0, 4.0, 2.0] });
T.chair_row = recipe('Row of chairs', [4, 1], Array.from({ length: 4 }).flatMap((_, i) => [
  box(0.26 + i, 0.26, 0, 0.32 + i, 0.32, 0.44, '#5e4128'), box(0.68 + i, 0.26, 0, 0.74 + i, 0.32, 0.44, '#5e4128'),
  box(0.26 + i, 0.68, 0, 0.32 + i, 0.74, 0.44, '#5e4128'), box(0.68 + i, 0.68, 0, 0.74 + i, 0.74, 0.44, '#5e4128'),
  box(0.24 + i, 0.24, 0.44, 0.76 + i, 0.76, 0.5, '#8a6440'), box(0.24 + i, 0.22, 0.5, 0.76 + i, 0.3, 0.98, '#7a5534'),
]), { collide: [0.05, 0.15, 3.95, 0.85] });
T.trestle_table = recipe('Trestle table', [3, 1], [box(0.1, 0.2, 0.0, 0.18, 0.28, 0.72, '#5e5e5e'), box(2.82, 0.2, 0.0, 2.9, 0.28, 0.72, '#5e5e5e'), box(0.1, 0.72, 0.0, 0.18, 0.8, 0.72, '#5e5e5e'), box(2.82, 0.72, 0.0, 2.9, 0.8, 0.72, '#5e5e5e'), box(0.05, 0.15, 0.72, 2.95, 0.85, 0.77, '#c9b890')], { collide: [0.05, 0.15, 2.95, 0.85] });

// Servo, farm, scenery.
T.fuel_pump = recipe('Fuel pump', [1, 1], [box(0.3, 0.3, 0.0, 0.7, 0.7, 1.45, '#c0392b', [faceRect('front', 0.33, 0.95, 0.67, 1.3, '#e8e2cc'), faceRect('front', 0.38, 1.0, 0.62, 1.2, '#2a2d2f'), faceRect('right', 0.35, 0.5, 0.65, 0.9, '#e8e2cc')]), box(0.28, 0.28, 1.45, 0.72, 0.72, 1.55, '#e8e2cc'), box(0.6, 0.68, 0.7, 0.66, 0.72, 1.0, '#2a2d2f')], { collide: [0.3, 0.3, 0.7, 0.7] });
T.tractor = recipe('Old tractor', [3, 2], [cyl(0.6, 0.3, 0.45, 0, 0.9, '#2a2d2f'), cyl(0.6, 1.7, 0.45, 0, 0.9, '#2a2d2f'), cyl(2.15, 0.35, 0.3, 0, 0.6, '#2a2d2f'), cyl(2.15, 1.65, 0.3, 0, 0.6, '#2a2d2f'), box(0.5, 0.45, 0.45, 2.4, 1.55, 1.0, '#a8451f'), box(0.4, 0.55, 1.0, 1.2, 1.45, 1.9, '#b9bfc2'), box(1.7, 0.7, 1.0, 2.6, 1.3, 1.35, '#a8451f'), box(0.35, 0.5, 1.9, 1.25, 1.5, 1.95, '#8c3a1a')], { collide: [0.1, 0.0, 2.9, 2.0] });
T.hay_bale = recipe('Hay bale', [1, 1], [box(0.08, 0.1, 0.0, 0.92, 0.9, 0.7, '#cdb464', [faceLine('front', [0.08, 0.25], [0.92, 0.25], '#8f7a3c', 1), faceLine('front', [0.08, 0.5], [0.92, 0.5], '#8f7a3c', 1), faceRect('right', 0.1, 0.1, 0.9, 0.65, '#b8a054')])], { collide: [0.08, 0.1, 0.92, 0.9] });
for (const [id, name, body, roof] of [['car_red', 'Abandoned car', '#a6372b', '#8f2f25'], ['car_blue', 'Abandoned car', '#2f5f8a', '#274f74'], ['car_white', 'Abandoned car', '#d4d4cc', '#bdbdb4'], ['car_green', 'Abandoned car', '#4a6a45', '#3f5c3b'], ['car_ute', 'Abandoned ute', '#b08a3a', '#9a7731']]) {
  // The picture is drawn by src/render/cardraw.js from `car`; the parts are the bounds (and the sort box) only.
  const ute = id === 'car_ute';
  T[id] = recipe(name, [4, 2], [box(0.1, 0.12, 0.0, 3.9, 1.88, 0.8, body), box(ute ? 1.75 : 0.95, 0.2, 0.8, ute ? 3.25 : 2.95, 1.8, ute ? 1.3 : 1.36, roof)], { collide: [0.1, 0.1, 3.9, 1.9], car: { body, roof, glass: '#7e9aa5', ute, seams: ute ? [2.15, 3.05] : [1.45, 2.4] } });
}
T.headstone = recipe('Headstone', [1, 1], [box(0.2, 0.4, 0.0, 0.8, 0.6, 0.12, '#8d8a80'), box(0.3, 0.45, 0.12, 0.7, 0.55, 0.95, '#a39f94', [faceRect('front', 0.38, 0.6, 0.62, 0.66, '#6f6c62'), faceRect('front', 0.38, 0.5, 0.62, 0.54, '#6f6c62')])], { collide: [0.25, 0.4, 0.75, 0.6] });
T.silo = recipe('Grain silo', [4, 4], [cyl(2.0, 2.0, 1.75, 0, 8.2, '#b4bcc0', { rings: [0.12, 0.24, 0.36, 0.48, 0.6, 0.72, 0.84] }), cyl(2.0, 2.0, 1.3, 8.2, 8.9, '#9aa3a7'), cyl(2.0, 2.0, 0.7, 8.9, 9.5, '#848d91'), cyl(2.0, 2.0, 0.18, 9.5, 9.9, '#6f787c')], { collide: [0.3, 0.3, 3.7, 3.7] });
T.rail_x = recipe('Railway track', [1, 1], [box(0.0, 0.0, 0.0, 1.0, 1.0, 0.02, '#827d72'), box(0.05, 0.02, 0.02, 0.17, 0.98, 0.07, '#4a3a2a'), box(0.55, 0.02, 0.02, 0.67, 0.98, 0.07, '#4a3a2a'), box(0.0, 0.18, 0.07, 1.0, 0.24, 0.12, '#8f8f8a'), box(0.0, 0.76, 0.07, 1.0, 0.82, 0.12, '#8f8f8a')], { solid: false, flat: true });
T.goalpost = recipe('Goalposts', [1, 1], [box(0.1, 0.45, 0, 0.16, 0.51, 5.5, '#e8e2cc'), box(0.46, 0.45, 0, 0.52, 0.51, 7.2, '#e8e2cc'), box(0.82, 0.45, 0, 0.88, 0.51, 5.5, '#e8e2cc')], { solid: false });
T.rubbish_heap = recipe('Rubbish heap', [2, 2], [box(0.1, 0.15, 0.0, 1.9, 1.85, 0.5, '#6b6354', [topRect(0.3, 0.3, 1.0, 1.0, 0.5, '#8c2f2a'), topRect(1.1, 0.5, 1.7, 1.2, 0.5, '#3f6a8a')]), box(0.4, 0.4, 0.5, 1.5, 1.5, 0.95, '#847a68', [topRect(0.6, 0.6, 1.2, 1.2, 0.95, '#c9b27a')]), box(1.0, 0.8, 0.5, 1.7, 1.7, 0.8, '#5a5f4a')], { container: 'tip', collide: [0.1, 0.15, 1.9, 1.85] });
T.skip_bin = recipe('Skip bin', [2, 1], [box(0.05, 0.1, 0.0, 1.95, 0.9, 0.9, '#c7a02a', [faceRect('front', 0.1, 0.1, 1.9, 0.8, '#b08a1f'), faceLine('front', [0.05, 0.5], [1.95, 0.5], '#8a6a14', 1.5)]), box(0.0, 0.05, 0.9, 2.0, 0.95, 0.96, '#a67c18')], { container: 'bin', collide: [0.05, 0.1, 1.95, 0.9] });
T.caravan_bunk = recipe('Caravan bunk', [1, 2], [box(0.08, 0.05, 0.0, 0.92, 1.95, 0.4, '#6f5a3a'), box(0.1, 0.08, 0.4, 0.9, 1.7, 0.55, '#d9d2a0'), box(0.1, 0.08, 0.55, 0.9, 0.5, 0.65, '#e8e2cc')], { collide: [0.08, 0.05, 0.92, 1.95] });
T.bench = recipe('Bench', [2, 1], [box(0.1, 0.3, 0.0, 0.2, 0.7, 0.42, '#5e4128'), box(1.8, 0.3, 0.0, 1.9, 0.7, 0.42, '#5e4128'), box(0.05, 0.25, 0.42, 1.95, 0.75, 0.5, '#8a6440')], { collide: [0.05, 0.25, 1.95, 0.75] });

// Recipes already in the file are kept as they are (it can be edited by hand), except the ones listed here, which this file owns.
// ---- Milestone 6: things you build ----
T.built_crate = recipe('Wooden crate', [1, 1], [
  box(0.08, 0.08, 0, 0.92, 0.92, 0.62, '#b58a58', [faceLine('front', [0.08, 0.2], [0.92, 0.2], '#8a6638', 1.2), faceLine('front', [0.08, 0.4], [0.92, 0.4], '#8a6638', 1.2), faceLine('right', [0.08, 0.2], [0.92, 0.2], '#8a6638', 1.2), faceLine('right', [0.08, 0.4], [0.92, 0.4], '#8a6638', 1.2)]),
  box(0.06, 0.06, 0.62, 0.94, 0.94, 0.68, '#c49a66'),
], { container: 'crate', collide: [0.08, 0.08, 0.92, 0.92] });
T.built_bed = recipe('Bed', [1, 2], [
  box(0.05, 0.05, 0.1, 0.95, 1.95, 0.32, '#9a7448'),
  box(0.05, 0.05, 0, 0.12, 0.12, 0.1, '#7a5534'), box(0.88, 0.05, 0, 0.95, 0.12, 0.1, '#7a5534'), box(0.05, 1.88, 0, 0.12, 1.95, 0.1, '#7a5534'), box(0.88, 1.88, 0, 0.95, 1.95, 0.1, '#7a5534'),
  box(0.1, 0.1, 0.32, 0.9, 1.9, 0.46, '#d7d0bd', [faceLine('front', [0.1, 0.1], [0.9, 0.1], '#b9b19a', 1)]),
  box(0.15, 0.12, 0.46, 0.85, 0.5, 0.54, '#e8e4d6'),
], { collide: [0.05, 0.05, 0.95, 1.95] });
T.rain_collector = recipe('Rain collector', [2, 2], [
  box(0.15, 0.15, 0, 0.25, 0.25, 0.9, '#7a5534'), box(1.75, 0.15, 0, 1.85, 0.25, 0.9, '#7a5534'), box(0.15, 1.75, 0, 0.25, 1.85, 0.9, '#7a5534'), box(1.75, 1.75, 0, 1.85, 1.85, 0.9, '#7a5534'),
  cyl(1.0, 1.0, 0.5, 0, 0.8, '#6b7f8c', { rings: [0.3, 0.55] }),
  box(0.1, 0.1, 0.9, 1.9, 1.9, 0.96, '#4f739d'),
], { collide: [0.1, 0.1, 1.9, 1.9] });
T.campfire = recipe('Campfire', [1, 1], [
  cyl(0.5, 0.5, 0.42, 0, 0.12, '#6a645c'), cyl(0.5, 0.5, 0.28, 0.12, 0.16, '#2b2620'),
  box(0.25, 0.42, 0.16, 0.75, 0.52, 0.28, '#6b4a2e'), box(0.42, 0.25, 0.16, 0.52, 0.75, 0.3, '#7a5534'),
], { solid: false, collide: [0.2, 0.2, 0.8, 0.8] });
// A petrol generator on a steel frame: red body, black engine housing, a pull-start, an exhaust and a socket panel on the front.
T.generator = recipe('Generator', [1, 1], [
  box(0.14, 0.2, 0, 0.86, 0.8, 0.07, '#2a2d2f'),
  box(0.2, 0.26, 0.07, 0.8, 0.74, 0.55, '#b8322a', [faceRect('front', 0.52, 0.12, 0.74, 0.38, '#e9dcc0'), faceRect('front', 0.58, 0.18, 0.68, 0.3, '#2f362c'), faceRect('right', 0.16, 0.12, 0.5, 0.4, '#8a2018')]),
  box(0.26, 0.32, 0.55, 0.6, 0.68, 0.74, '#3a3d40', [faceRect('front', 0.06, 0.04, 0.22, 0.12, '#c9ced4')]),
  box(0.62, 0.4, 0.55, 0.74, 0.6, 0.66, '#c9ced4'),
  box(0.7, 0.2, 0.3, 0.76, 0.26, 0.5, '#2a2d2f'),
], { solid: true, collide: [0.14, 0.2, 0.86, 0.8] });
const REPLACE = new Set(['car_red', 'car_blue', 'car_white', 'car_green', 'car_ute', 'chair_row']);
const added = [];
for (const [k, v] of Object.entries(T)) { if (!file.types[k] || REPLACE.has(k)) { file.types[k] = v; added.push(k); } }
writeFileSync(PATH, JSON.stringify(file, null, 1) + '\n');
console.log('furniture: added', added.length, 'recipes;', Object.keys(file.types).length, 'in all');
