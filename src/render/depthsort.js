/**
 * Depth sorting by 3D boxes. Two things only need ordering if their screen rectangles overlap;
 * then a separating plane decides: the box on the camera side (+x, +y or +z) is in front.
 * The pairwise results form a graph, which a depth-first walk turns into a back-to-front order.
 * Correct from every side, for walls on tile edges, multi-tile furniture and moving characters.
 * Allocation-free per frame once the capacity has grown to fit.
 */

const EPS = 1e-6;

/**
 * Compare two boxes stored as [x0,y0,z0,x1,y1,z1] at offsets a and b of `boxes`. When they are apart along more than one axis
 * and those axes disagree (one says A is in front, another says behind), no line from the camera passes through both, so they
 * never cover each other: that is UNRELATED, and no order is set (Milestone 6B: a ground-floor wall beside you and a storey below
 * is east of you, which says "in front", but below you, which says "behind"; taking either made loops in the order).
 * @param {Float64Array} boxes
 * @param {number} a offset of the first box
 * @param {number} b offset of the second box
 * @returns {number} -1 if A is behind B, 1 if A is in front, 0 if they intersect, 2 if they can never cover each other
 */
export function compareBoxes(boxes, a, b) {
  let front = 0, back = 0;
  for (let k = 0; k < 3; k++) {
    if (boxes[a + k + 3] <= boxes[b + k] + EPS) back++;
    else if (boxes[b + k + 3] <= boxes[a + k] + EPS) front++;
  }
  if (front && back) return UNRELATED;
  return front ? 1 : back ? -1 : 0;
}

/** compareBoxes: two boxes that can never cover each other on screen. */
export const UNRELATED = 2;

/**
 * Order two boxes that intersect (no separating plane). They are put in order along the axis where
 * they overlap least, which is the way they would separate if pushed apart; centre sums settle a
 * perfect tie. Works on any array-like with boxes at offsets a and b.
 * @param {ArrayLike<number>} boxes
 * @param {number} a
 * @param {number} b
 * @returns {number} -1 if A is behind B, 1 if A is in front (never 0 for different boxes)
 */
export function tieBreak(boxes, a, b) {
  let axis = 0, least = Infinity;
  for (let k = 0; k < 3; k++) {
    const lo = boxes[a + k] > boxes[b + k] ? boxes[a + k] : boxes[b + k];
    const hi = boxes[a + k + 3] < boxes[b + k + 3] ? boxes[a + k + 3] : boxes[b + k + 3];
    if (hi - lo < least) { least = hi - lo; axis = k; }
  }
  const ca = boxes[a + axis] + boxes[a + axis + 3], cb = boxes[b + axis] + boxes[b + axis + 3];
  if (Math.abs(ca - cb) > EPS) return ca < cb ? -1 : 1;
  let sa = 0, sb = 0;
  for (let k = 0; k < 6; k++) { sa += boxes[a + k]; sb += boxes[b + k]; }
  return sa < sb ? -1 : sa > sb ? 1 : 0;
}

export class DepthSorter {
  /** @param {number} [capacity] */
  constructor(capacity = 512) {
    this.n = 0;
    this.pairsTested = 0;
    this.edges = 0;
    this._alloc(capacity, capacity * 8);
    this.cells = new Int32Array(1024);
    this.cellStart = new Int32Array(1025);
    this.cellFill = new Int32Array(1024);
  }

  _alloc(cap, edgeCap) {
    const old = this.cap ? { boxes: this.boxes, rects: this.rects } : null;
    this.cap = cap;
    this.boxes = new Float64Array(cap * 6);
    this.rects = new Float64Array(cap * 4);
    if (old) { this.boxes.set(old.boxes); this.rects.set(old.rects); }
    this.head = new Int32Array(cap);
    this.state = new Uint8Array(cap);
    this.cursor = new Int32Array(cap);
    this.stack = new Int32Array(cap);
    this.order = new Int32Array(cap);
    this._edgeAlloc(edgeCap);
  }

  _edgeAlloc(edgeCap) {
    const oldNext = this.next, oldTo = this.to;
    this.edgeCap = edgeCap;
    this.next = new Int32Array(edgeCap);
    this.to = new Int32Array(edgeCap);
    if (oldNext && edgeCap > oldNext.length) { this.next.set(oldNext); this.to.set(oldTo); }
  }

  /** Forget all items. */
  reset() { this.n = 0; }

  /**
   * Add an item. Returns its index (the order returned by sort() refers to these indexes).
   * Box in metres, rect in world px [u0, v0, u1, v1].
   * @returns {number}
   */
  add(x0, y0, z0, x1, y1, z1, u0, v0, u1, v1) {
    if (this.n >= this.cap) this._alloc(this.cap * 2, this.edgeCap);
    const i = this.n++;
    const b = i * 6, r = i * 4;
    this.boxes[b] = x0; this.boxes[b + 1] = y0; this.boxes[b + 2] = z0;
    this.boxes[b + 3] = x1; this.boxes[b + 4] = y1; this.boxes[b + 5] = z1;
    this.rects[r] = u0; this.rects[r + 1] = v0; this.rects[r + 2] = u1; this.rects[r + 3] = v1;
    return i;
  }

  _addEdge(front, back, e) {
    if (e >= this.edgeCap) this._edgeAlloc(this.edgeCap * 2);
    this.to[e] = back;
    this.next[e] = this.head[front];
    this.head[front] = e;
  }

  /**
   * Compute a back-to-front order. Returns a view of length n.
   * @returns {Int32Array}
   */
  sort() {
    const n = this.n, R = this.rects, B = this.boxes;
    this.head.fill(-1, 0, n);
    if (n === 0) return this.order.subarray(0, 0);
    let minU = Infinity, minV = Infinity, maxU = -Infinity, maxV = -Infinity;
    for (let i = 0; i < n; i++) {
      const r = i * 4;
      if (R[r] < minU) minU = R[r];
      if (R[r + 1] < minV) minV = R[r + 1];
      if (R[r + 2] > maxU) maxU = R[r + 2];
      if (R[r + 3] > maxV) maxV = R[r + 3];
    }
    let cell = 96;
    let cols = Math.ceil((maxU - minU) / cell) + 1, rows = Math.ceil((maxV - minV) / cell) + 1;
    while (cols * rows > 4096) { cell *= 2; cols = Math.ceil((maxU - minU) / cell) + 1; rows = Math.ceil((maxV - minV) / cell) + 1; }
    const nc = cols * rows;
    if (this.cellStart.length < nc + 1) { this.cellStart = new Int32Array(nc + 1); this.cellFill = new Int32Array(nc); }
    const start = this.cellStart, fill = this.cellFill;
    start.fill(0, 0, nc + 1);
    let total = 0;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < n; i++) {
        const r = i * 4;
        const c0 = Math.floor((R[r] - minU) / cell), c1 = Math.floor((R[r + 2] - minU) / cell);
        const r0 = Math.floor((R[r + 1] - minV) / cell), r1 = Math.floor((R[r + 3] - minV) / cell);
        for (let cy = r0; cy <= r1; cy++) {
          for (let cx = c0; cx <= c1; cx++) {
            const c = cy * cols + cx;
            if (pass === 0) { start[c + 1]++; total++; } else this.cells[start[c] + fill[c]++] = i;
          }
        }
      }
      if (pass === 0) {
        for (let c = 0; c < nc; c++) start[c + 1] += start[c];
        if (this.cells.length < total) this.cells = new Int32Array(total * 2);
        fill.fill(0, 0, nc);
      }
    }
    let e = 0, tested = 0;
    for (let c = 0; c < nc; c++) {
      const cx = c % cols, cy = (c - cx) / cols;
      for (let p = start[c]; p < start[c + 1]; p++) {
        const i = this.cells[p], ri = i * 4;
        for (let q = p + 1; q < start[c + 1]; q++) {
          const j = this.cells[q], rj = j * 4;
          if (R[ri] >= R[rj + 2] || R[rj] >= R[ri + 2] || R[ri + 1] >= R[rj + 3] || R[rj + 1] >= R[ri + 3]) continue;
          // Test each pair once: in the cell holding the top-left corner of the overlap.
          const ou = R[ri] > R[rj] ? R[ri] : R[rj], ov = R[ri + 1] > R[rj + 1] ? R[ri + 1] : R[rj + 1];
          if (Math.floor((ou - minU) / cell) !== cx || Math.floor((ov - minV) / cell) !== cy) continue;
          tested++;
          let cmp = compareBoxes(B, i * 6, j * 6);
          if (cmp === UNRELATED) continue;
          if (cmp === 0) cmp = tieBreak(B, i * 6, j * 6) || (i < j ? -1 : 1);
          if (cmp < 0) this._addEdge(j, i, e++); else this._addEdge(i, j, e++);
        }
      }
    }
    this.pairsTested = tested;
    this.edges = e;
    // Depth-first: emit an item after everything behind it.
    const state = this.state, cursor = this.cursor, stack = this.stack, order = this.order, head = this.head, next = this.next, to = this.to;
    state.fill(0, 0, n);
    let out = 0;
    for (let s = 0; s < n; s++) {
      if (state[s]) continue;
      let sp = 0;
      stack[sp++] = s; state[s] = 1; cursor[s] = head[s];
      while (sp) {
        const t = stack[sp - 1];
        const k = cursor[t];
        if (k !== -1) {
          cursor[t] = next[k];
          const b = to[k];
          if (state[b] === 0) { state[b] = 1; cursor[b] = head[b]; stack[sp++] = b; }
        } else {
          state[t] = 2; order[out++] = t; sp--;
        }
      }
    }
    return order.subarray(0, out);
  }
}
