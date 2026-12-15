/**
 * New wall materials and types for the town (brick, render, fibro and painted weatherboard in several
 * colours, tin sheds, concrete block), merged into data/walls.json. Existing ones are never changed.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const PATH = new URL('../../data/walls.json', import.meta.url);
const file = JSON.parse(readFileSync(PATH, 'utf8'));
// id, name, ext material colours, wall height
const NEW = [
  ['brick_red', 'Red brick wall', { color: '#a35a47', line: '#8c4a3a', board: 0.075, seam: '#4a2a22' }, 2.7],
  ['brick_brown', 'Brown brick wall', { color: '#8d6448', line: '#775239', board: 0.075, seam: '#3f2c20' }, 2.7],
  ['brick_cream', 'Cream brick wall', { color: '#cdb98f', line: '#b8a47b', board: 0.075, seam: '#5a4d36' }, 2.7],
  ['fibro_pale', 'Fibro wall', { color: '#e2d8bc', line: '#cdc3a4', board: 0, vgroove: 0.6, seam: '#6a6250' }, 2.6],
  ['fibro_mint', 'Painted fibro wall', { color: '#b9cdb4', line: '#a3b79e', board: 0, vgroove: 0.6, seam: '#5a6650' }, 2.6],
  ['wb_green', 'Green weatherboard wall', { color: '#a7b896', line: '#90a17f', board: 0.17, seam: '#4f5a44' }, 2.7],
  ['wb_blue', 'Blue weatherboard wall', { color: '#a2b6c0', line: '#8aa0ab', board: 0.17, seam: '#4a5a62' }, 2.7],
  ['wb_white', 'White weatherboard wall', { color: '#ebe6d6', line: '#d5cfbc', board: 0.17, seam: '#5c5446' }, 2.7],
  ['wb_yellow', 'Yellow weatherboard wall', { color: '#e1d092', line: '#cbba7c', board: 0.17, seam: '#5c5436' }, 2.7],
  ['render_white', 'White rendered wall', { color: '#e7e3d6', line: '#d3cebd', board: 0, seam: '#6a6454' }, 3.1],
  ['render_cream', 'Cream rendered wall', { color: '#e4d8b0', line: '#cfc399', board: 0, seam: '#6a6246' }, 3.1],
  ['shop_brick', 'Shopfront brick wall', { color: '#a8624a', line: '#8e5039', board: 0.075, seam: '#4a2a22' }, 3.1],
  ['block_grey', 'Block wall', { color: '#b5b8b2', line: '#9fa29c', board: 0.2, seam: '#555853' }, 3.1],
  ['hall_green', 'Green weatherboard hall wall', { color: '#a9b79a', line: '#93a184', board: 0.17, seam: '#4a5440' }, 3.1],
  ['school_cream', 'School weatherboard wall', { color: '#dccfa3', line: '#c7ba8d', board: 0.17, seam: '#5a5036' }, 3.1],
  ['iron_green', 'Green tin wall', { color: '#8fa48e', line: '#7b907a', rib: 0.15, seam: '#4a5a49' }, 2.5],
  ['iron_cream', 'Cream tin wall', { color: '#d8d1b4', line: '#c2bb9e', rib: 0.15, seam: '#6a6550' }, 2.5],
  ['caravan_cream', 'Caravan wall', { color: '#efe8d4', line: '#dcd5c0', board: 0, seam: '#7a7360' }, 2.2],
  ['caravan_sage', 'Caravan wall', { color: '#d3dccb', line: '#bfc9b6', board: 0, seam: '#6a7262' }, 2.2],
  ['caravan_sand', 'Caravan wall', { color: '#e6d4a8', line: '#d1bf95', board: 0, seam: '#6a5f42' }, 2.2],
];
let n = 0;
for (const [id, name, mat, height] of NEW) {
  if (!file.materials[id]) file.materials[id] = mat;
  if (!file.types.some((t) => t.id === id)) {
    file.types.push({ id, name, kind: 'wall', height, thickness: id.startsWith('caravan') ? 0.08 : 0.12, blocksMove: true, blocksSight: true, ext: id, int: 'vj' });
    n++;
  }
}
// Inside walls for tall commercial rooms (a taller plaster wall).
if (!file.types.some((t) => t.id === 'plaster_tall')) file.types.push({ id: 'plaster_tall', name: 'Inside wall', kind: 'wall', height: 3.1, thickness: 0.1, blocksMove: true, blocksSight: true, ext: 'vj', int: 'vj' });
if (!file.types.some((t) => t.id === 'plaster_low')) file.types.push({ id: 'plaster_low', name: 'Low partition', kind: 'wall', height: 2.2, thickness: 0.08, blocksMove: true, blocksSight: true, ext: 'vj', int: 'vj' });
// A low glass-front partition for a clinic's treatment beds, and a fence for the town's yards and lots.
if (!file.types.some((t) => t.id === 'fence_picket')) file.types.push({ id: 'fence_picket', name: 'Picket fence', kind: 'fence', style: 'rail', height: 1.0, thickness: 0.08, blocksMove: true, blocksSight: false });
writeFileSync(PATH, JSON.stringify(file, null, 2) + '\n');
console.log('walls: added', n, 'types;', file.types.length, 'in all');
