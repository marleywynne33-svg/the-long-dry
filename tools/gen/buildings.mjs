/**
 * Building templates for the town (Milestone 5). Each function builds a template with the Tpl helper
 * and returns it; build() writes them all to data/buildings/*.json and flushes the sign recipes.
 */
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { Tpl, sign, flushRecipes } from './kit.mjs';
import { houses } from './houses.mjs';
import { shops } from './shops.mjs';
import { farms } from './farms.mjs';

const DIR = new URL('../../data/buildings/', import.meta.url);
const out = {};
const add = (t) => { out[t.t.id] = t.json(); return t; };

/** The awning along a shop front: an outdoor room with a low roof and its sign. */
function awning(t, w) {
  t.room('awning', 'Awning', 'verandah', 'concrete', [[0, 0, w, 2]], { outdoor: true });
  t.roof({ kind: 'skillion', rect: [0, 0, w, 2], overhang: 0.25, high: 2.9, low: 2.55, slope: 'N', covers: ['awning'], recolour: false, color: '#b8b2a0' });
}

// ---------------------------------------------------------------------------------------------
// Harkin's Foodmart: 28 x 22. Front (the street) is the north side.
{
  const t = new Tpl('foodmart', "Harkin's Foodmart", 28, 22, { ext: 'shop_brick', power: true });
  t.room('shop', 'Shop floor', 'supermarket', 'tiles', [[0, 2, 28, 14]]);
  t.room('storeroom', 'Storeroom', 'storeroom', 'lino', [[0, 16, 16, 6]]);
  t.room('staff', 'Staff room', 'staff', 'lino', [[16, 16, 12, 6]]);
  awning(t, 28);
  sign('foodmart', "HARKIN'S FOODMART", 14, '#3d4a2f', '#f0ecd8');
  t.door('N', 13, 2, 'Front door');
  t.windows('N', 1, 2, 26, [11, 12, 13]);
  t.windows('W', 0, 4, 8);
  t.door('N', 12, 16, 'Storeroom door');
  t.door('W', 16, 18, 'Staff room door');
  t.door('N', 24, 22, 'Staff door', { locked: true });
  t.keep(11, 2, 6, 3);
  t.row('checkout', 3, 4, 2, 4, 0);
  t.furn('shop_counter', 22, 3);
  t.row('drink_fridge', 0, 3, 7, 0, 1, 'E');
  for (const y of [6, 9, 12, 15]) for (const x of [2, 4, 6, 8, 16, 18, 20, 22]) t.furn('shop_shelf', x, y);
  for (const x of [1, 3, 5, 7, 9, 11, 13]) { t.furn('crate_stack', x, 17); t.furn('crate_stack', x, 20); }
  t.furn('locker_bank', 17, 17); t.furn('filing_cabinet', 20, 17); t.furn('counter', 23, 17); t.furn('counter', 24, 17);
  t.maybe('drum', 1, 13, 0.5); t.maybe('drum', 26, 13, 0.4);
  t.roof({ kind: 'gable', rect: [0, 2, 28, 20], overhang: 0.4, eave: 3.1, rise: 1.5, covers: ['shop', 'storeroom', 'staff'], color: '#8b956f' });
  add(t);
}

const houseWarnings = [...houses(add), ...shops(add), ...farms(add)];

export function build() {
  for (const w of houseWarnings) console.log('  warning:', w);
  mkdirSync(DIR, { recursive: true });
  for (const [id, t] of Object.entries(out)) writeFileSync(new URL(id + '.json', DIR), JSON.stringify(t, null, 1) + '\n');
  // The game loads only what the manifest lists.
  const mp = new URL('../../data/manifest.json', import.meta.url);
  const man = JSON.parse(readFileSync(mp, 'utf8'));
  for (const id of Object.keys(out)) { const f = 'data/buildings/' + id + '.json'; if (!man.buildings.includes(f)) man.buildings.push(f); }
  writeFileSync(mp, JSON.stringify(man, null, 2) + '\n');
  const n = flushRecipes();
  console.log('buildings: wrote', Object.keys(out).length, 'templates and', n, 'sign recipes');
  return Object.keys(out);
}
