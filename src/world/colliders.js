/**
 * Static collision index: solid furniture (rects) and props (rects or circles),
 * bucketed per tile so a query only looks at nearby shapes. Rebuild after furniture moves.
 */

export const SHAPE_RECT = 0;
export const SHAPE_CIRCLE = 1;

/**
 * @typedef {Object} ColliderIndex
 * @property {number} count
 * @property {Uint8Array} kind     SHAPE_RECT or SHAPE_CIRCLE
 * @property {Float64Array} data   4 numbers per shape: rect x0,y0,x1,y1 or circle cx,cy,r,0
 * @property {Int32Array} owner    furniture id (>= 0) or -(prop id + 1)
 * @property {Int32Array} cellStart  per tile, offset into cellItems (length tiles + 1)
 * @property {Int32Array} cellItems
 * @property {Uint32Array} stamp
 * @property {number} stampValue
 * @property {number} width
 * @property {number} height
 */

/**
 * Build the index from the world's furniture and props.
 * @param {import('./world.js').World} w
 * @returns {ColliderIndex}
 */
export function buildColliders(w) {
  /** @type {number[][]} */
  const shapes = [];
  for (const f of w.furniture) {
    if (!f.solid) continue;
    shapes.push([SHAPE_RECT, f.collide[0], f.collide[1], f.collide[2], f.collide[3], f.id]);
  }
  for (const p of w.props) {
    if (!p.collide) continue;
    if (p.collide.circle) shapes.push([SHAPE_CIRCLE, p.x, p.y, p.collide.circle, 0, -(p.id + 1)]);
    else shapes.push([SHAPE_RECT, ...p.collide.rect, -(p.id + 1)]);
  }
  const n = shapes.length;
  const kind = new Uint8Array(n), data = new Float64Array(n * 4), owner = new Int32Array(n);
  const tiles = w.width * w.height;
  const counts = new Int32Array(tiles + 1);
  const bounds = (s) => s[0] === SHAPE_RECT ? [s[1], s[2], s[3], s[4]] : [s[1] - s[3], s[2] - s[3], s[1] + s[3], s[2] + s[3]];
  const visit = (s, fn) => {
    const [x0, y0, x1, y1] = bounds(s);
    for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(w.height - 1, Math.floor(y1)); y++) {
      for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(w.width - 1, Math.floor(x1)); x++) fn(y * w.width + x);
    }
  };
  shapes.forEach((s, i) => {
    kind[i] = s[0]; data[i * 4] = s[1]; data[i * 4 + 1] = s[2]; data[i * 4 + 2] = s[3]; data[i * 4 + 3] = s[4]; owner[i] = s[5];
    visit(s, (t) => { counts[t + 1]++; });
  });
  for (let t = 0; t < tiles; t++) counts[t + 1] += counts[t];
  const cellStart = counts;
  const fill = new Int32Array(tiles);
  const cellItems = new Int32Array(cellStart[tiles]);
  shapes.forEach((s, i) => visit(s, (t) => { cellItems[cellStart[t] + fill[t]++] = i; }));
  return { count: n, kind, data, owner, cellStart, cellItems, stamp: new Uint32Array(n), stampValue: 0, width: w.width, height: w.height };
}

/**
 * Collect shapes whose tiles touch the box [x0,x1]x[y0,y1]. Each shape appears once.
 * @param {ColliderIndex} ix
 * @param {number} x0
 * @param {number} y0
 * @param {number} x1
 * @param {number} y1
 * @param {Int32Array} out
 * @returns {number} how many were written to out
 */
export function queryColliders(ix, x0, y0, x1, y1, out) {
  ix.stampValue = (ix.stampValue + 1) >>> 0;
  if (ix.stampValue === 0) { ix.stamp.fill(0); ix.stampValue = 1; }
  const sv = ix.stampValue;
  let n = 0;
  const tx0 = Math.max(0, Math.floor(x0)), ty0 = Math.max(0, Math.floor(y0));
  const tx1 = Math.min(ix.width - 1, Math.floor(x1)), ty1 = Math.min(ix.height - 1, Math.floor(y1));
  for (let y = ty0; y <= ty1; y++) {
    for (let x = tx0; x <= tx1; x++) {
      const t = y * ix.width + x;
      for (let k = ix.cellStart[t]; k < ix.cellStart[t + 1]; k++) {
        const i = ix.cellItems[k];
        if (ix.stamp[i] === sv) continue;
        ix.stamp[i] = sv;
        if (n < out.length) out[n++] = i;
      }
    }
  }
  return n;
}
