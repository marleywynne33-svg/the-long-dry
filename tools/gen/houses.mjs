/**
 * Six house designs for the town's 30 lots (Milestone 5). Each faces south (front door and verandah on the
 * south wall); the map mirrors them (mirror: "y" for houses on the south side of a street, "x" for variety).
 * Walls are recoloured per lot by the map. Rooms are furnished automatically, so no two plans match.
 */
import { Tpl } from './kit.mjs';

export const SPEC = {
  kitchen: [{ type: 'counter', wall: 'N', n: 2 }, { type: 'counter_sink', wall: 'N' }, { type: 'stove', wall: 'N' }, { type: 'fridge', wall: 'N' }, { type: 'pantry', wall: 'E' }, { type: 'dining_table', wall: 'C' }, { type: 'chair', wall: 'C', n: 3, face: ['S', 'E', 'W'] }],
  lounge: [{ type: 'tv_unit', wall: 'N' }, { type: 'couch_3', wall: 'S' }, { type: 'coffee_table', wall: 'C' }, { type: 'armchair', wall: 'W' }, { type: 'bookshelf', wall: 'E' }],
  bed_main: [{ type: 'bed_double', wall: 'N' }, { type: 'wardrobe', wall: 'W' }, { type: 'bedside', wall: 'N' }, { type: 'dresser', wall: 'S' }],
  bed_small: [{ type: 'bed_single', wall: 'N' }, { type: 'bedside', wall: 'N' }, { type: 'wardrobe', wall: 'E' }],
  bath: [{ type: 'bath', wall: 'N' }, { type: 'toilet', wall: 'E' }, { type: 'vanity', wall: 'W' }, { type: 'washing_machine', wall: 'S' }],
  hall: [{ type: 'hall_table', wall: 'W' }],
};
// id, name, type, floor, preset
export const ROOM = {
  kitchen: ['Kitchen', 'kitchen', 'lino', 'kitchen'], lounge: ['Lounge room', 'lounge', 'carpet', 'lounge'], hall: ['Hall', 'hall', 'floorboards', 'hall'],
  bed1: ['Main bedroom', 'bedroom', 'carpet', 'bed_main'], bed2: ['Bedroom', 'bedroom', 'floorboards', 'bed_small'], bath: ['Bathroom', 'bathroom', 'tiles', 'bath'],
};

const PLANS = {
  a: { name: 'Cottage', w: 10, h: 11, rooms: { kitchen: [0, 0, 4, 4], lounge: [4, 0, 6, 5], bed1: [0, 4, 4, 5], hall: [4, 5, 2, 4], bath: [6, 5, 4, 2], bed2: [6, 7, 4, 2] }, links: [['kitchen', 'lounge'], ['lounge', 'hall'], ['hall', 'bed1'], ['hall', 'bath'], ['hall', 'bed2']], front: 4, back: 1 },
  b: { name: 'Family home', w: 11, h: 11, rooms: { lounge: [0, 0, 6, 4], kitchen: [6, 0, 5, 4], bed1: [0, 4, 4, 5], hall: [4, 4, 3, 5], bath: [7, 4, 4, 3], bed2: [7, 7, 4, 2] }, links: [['lounge', 'kitchen'], ['lounge', 'hall'], ['hall', 'bed1'], ['hall', 'bath'], ['hall', 'bed2']], front: 5, back: 8 },
  c: { name: 'Small house', w: 9, h: 11, rooms: { kitchen: [0, 0, 4, 5], lounge: [4, 0, 5, 5], bed1: [0, 5, 3, 4], hall: [3, 5, 3, 4], bath: [6, 5, 3, 2], bed2: [6, 7, 3, 2] }, links: [['kitchen', 'lounge'], ['lounge', 'hall'], ['hall', 'bed1'], ['hall', 'bath'], ['hall', 'bed2']], front: 4, back: 1 },
  d: { name: 'Corner house', w: 11, h: 11, rooms: { lounge: [0, 0, 5, 4], kitchen: [5, 0, 6, 4], bed1: [0, 4, 4, 5], hall: [4, 4, 3, 5], bath: [7, 4, 4, 2], bed2: [7, 6, 4, 3] }, links: [['lounge', 'kitchen'], ['kitchen', 'hall'], ['hall', 'bed1'], ['hall', 'bath'], ['hall', 'bed2']], front: 5, back: 7 },
  e: { name: 'Little cottage', w: 8, h: 11, rooms: { kitchen: [0, 0, 4, 4], lounge: [4, 0, 4, 5], bed1: [0, 4, 4, 5], hall: [4, 5, 2, 4], bath: [6, 5, 2, 4] }, links: [['kitchen', 'lounge'], ['lounge', 'hall'], ['hall', 'bed1'], ['hall', 'bath']], front: 4, back: 1 },
  f: { name: 'Low-set house', w: 11, h: 10, rooms: { lounge: [0, 0, 6, 4], kitchen: [6, 0, 5, 4], bed1: [0, 4, 4, 4], hall: [4, 4, 3, 4], bath: [7, 4, 4, 2], bed2: [7, 6, 4, 2] }, links: [['lounge', 'kitchen'], ['lounge', 'hall'], ['hall', 'bed1'], ['hall', 'bath'], ['hall', 'bed2']], front: 5, back: 8 },
};

export function houses(add) {
  const warn = [];
  for (const [key, P] of Object.entries(PLANS)) {
    const t = new Tpl('house_' + key, P.name, P.w, P.h, { ext: 'weatherboard', int: 'plaster', power: true });
    for (const [rid, rect] of Object.entries(P.rooms)) { const [n, type, floor] = ROOM[rid]; t.room(rid, n, type, floor, [rect]); }
    t.room('verandah', 'Verandah', 'verandah', 'deck', [[0, P.h - 2, P.w, 2]], { outdoor: true });
    P.links.forEach(([a, b]) => t.connect(a, b, ROOM[b][0] + ' door'));
    t.door('N', P.front, P.h - 2, 'Front door');
    t.door('N', P.back, 0, 'Back door');
    for (const rid of Object.keys(P.rooms)) if (rid !== 'hall') t.autoWindows(rid, { every: 2 });
    t.keepDoors();
    for (const rid of Object.keys(P.rooms)) { const spec = SPEC[ROOM[rid][3]]; t.furnishRoom(rid, spec); }
    // A little clutter that turns up by chance (the seed decides), and a rug in the lounge.
    t.t.optional.push({ type: 'rug', at: [(P.rooms.lounge ? P.rooms.lounge[0] : 4) + 1, (P.rooms.lounge ? P.rooms.lounge[1] : 0) + 1], chance: 0.5 });
    t.t.props.push({ type: 'post', at: [0.1, P.h - 0.1] }, { type: 'post', at: [P.w - 0.1, P.h - 0.1] }, { type: 'post', at: [P.front + 0.5 - 2.5 < 1 ? 1.5 : P.front - 1.5, P.h - 0.1] });
    t.roof({ kind: 'hip', rect: [0, 0, P.w, P.h - 2], overhang: 0.4, eave: 2.7, rise: 1.7, covers: Object.keys(P.rooms), color: '#8a8f92' });
    t.roof({ kind: 'skillion', rect: [0, P.h - 2, P.w, 2], overhang: 0.25, high: 2.62, low: 2.32, slope: 'S', covers: ['verandah'], color: '#8a8f92' });
    if (t.warnings) warn.push(...t.warnings.map((w) => 'house_' + key + ' ' + w));
    add(t);
  }
  return warn;
}
