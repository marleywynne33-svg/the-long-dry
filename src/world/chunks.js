/**
 * The map in chunks (Milestone 5): 32 x 32 tile squares. The simulation runs in full in the 5 x 5
 * chunks round the player and cheaply further out; everything that needs "what is near here" (zombie
 * tiers, containers, doors, the map screen) asks a chunk bucket instead of walking the whole world.
 * The tile arrays stay flat (about 100,000 tiles is small); chunks are spatial buckets over them.
 */

/**
 * How many chunk columns and rows the world has.
 * @param {import('./world.js').World} w
 * @returns {{cols:number, rows:number}}
 */
export function chunkGrid(w) {
  return { cols: Math.ceil(w.width / w.chunkSize), rows: Math.ceil(w.height / w.chunkSize) };
}

/**
 * The chunk index of a position (clamped onto the map).
 * @param {import('./world.js').World} w
 * @param {number} x
 * @param {number} y
 * @returns {number} cy * cols + cx
 */
export function chunkIdAt(w, x, y) {
  const { cols, rows } = chunkGrid(w);
  const cx = Math.max(0, Math.min(cols - 1, Math.floor(x / w.chunkSize)));
  const cy = Math.max(0, Math.min(rows - 1, Math.floor(y / w.chunkSize)));
  return cy * cols + cx;
}

/**
 * The chunk ids in the (2r+1) x (2r+1) square of chunks round a position, clipped to the map
 * (r = 2 is the 5 x 5 window that is simulated in full).
 * @param {import('./world.js').World} w
 * @param {number} x
 * @param {number} y
 * @param {number} [r]
 * @returns {number[]}
 */
export function windowAround(w, x, y, r = 2) {
  const { cols, rows } = chunkGrid(w);
  const id = chunkIdAt(w, x, y), cx = id % cols, cy = (id - cx) / cols;
  const out = [];
  for (let j = Math.max(0, cy - r); j <= Math.min(rows - 1, cy + r); j++) for (let i = Math.max(0, cx - r); i <= Math.min(cols - 1, cx + r); i++) out.push(j * cols + i);
  return out;
}

/**
 * Is (x, y) inside the full-simulation window round the centre (x0, y0)?
 * @param {import('./world.js').World} w
 * @param {number} x0 centre
 * @param {number} y0
 * @param {number} x
 * @param {number} y
 * @param {number} [r]
 * @returns {boolean}
 */
export function inWindow(w, x0, y0, x, y, r = 2) {
  const { cols } = chunkGrid(w), a = chunkIdAt(w, x0, y0), b = chunkIdAt(w, x, y);
  return Math.abs((a % cols) - (b % cols)) <= r && Math.abs(Math.floor(a / cols) - Math.floor(b / cols)) <= r;
}

/**
 * Bucket the world's furniture, props, doors and buildings by chunk (a thing that spans chunks is in
 * every chunk it touches). Built once; static things only.
 * @param {import('./world.js').World} w
 * @returns {{cols:number, rows:number, furniture:number[][], props:number[][], doors:number[][], buildings:number[][]}}
 */
export function buildChunkIndex(w) {
  const { cols, rows } = chunkGrid(w), n = cols * rows, S = w.chunkSize;
  const mk = () => Array.from({ length: n }, () => []);
  const idx = { cols, rows, furniture: mk(), props: mk(), doors: mk(), buildings: mk() };
  const put = (list, x0, y0, x1, y1, id) => {
    const c0 = Math.max(0, Math.floor(x0 / S)), c1 = Math.min(cols - 1, Math.floor((x1 - 1e-9) / S));
    const r0 = Math.max(0, Math.floor(y0 / S)), r1 = Math.min(rows - 1, Math.floor((y1 - 1e-9) / S));
    for (let j = r0; j <= r1; j++) for (let i = c0; i <= c1; i++) list[j * cols + i].push(id);
  };
  w.furniture.forEach((f, i) => put(idx.furniture, f.collide[0], f.collide[1], f.collide[2], f.collide[3], i));
  w.props.forEach((p, i) => put(idx.props, p.x, p.y, p.x + 1e-6, p.y + 1e-6, i));
  w.doors.forEach((d, i) => put(idx.doors, d.x, d.y, d.x + 1e-6, d.y + 1e-6, i));
  w.buildings.forEach((b, i) => put(idx.buildings, b.x, b.y, b.x + b.w, b.y + b.h, i));
  return idx;
}
