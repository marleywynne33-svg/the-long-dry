import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DepthSorter, compareBoxes } from '../src/render/depthsort.js';
import { boxRect, isoU, isoV, groundAt } from '../src/render/iso.js';
import { createRng, nextFloat } from '../src/core/random.js';

function sortBoxes(boxes) {
  const s = new DepthSorter(4);
  const r = new Float64Array(4);
  for (const b of boxes) { boxRect(b[0], b[1], b[2], b[3], b[4], b[5], r); s.add(...b, r[0], r[1], r[2], r[3]); }
  return Array.from(s.sort());
}

// Ground truth: cast the view ray (direction (1,1,1)) through a screen point; nearest hit has the largest exit t.
function rayExit(b, u, v) {
  const ax = (v / 16 + u / 32) / 2, ay = (v / 16 - u / 32) / 2;
  const t0 = Math.max(b[0] - ax, b[1] - ay, b[2]), t1 = Math.min(b[3] - ax, b[4] - ay, b[5]);
  return t1 > t0 + 1e-9 ? t1 : null;
}

const intersects = (a, b) => a[0] < b[3] && b[0] < a[3] && a[1] < b[4] && b[1] < a[4] && a[2] < b[5] && b[2] < a[5];

test('projection round-trips and box rects contain every corner', () => {
  const g = groundAt(isoU(12.25, 7.5), isoV(12.25, 7.5, 0));
  assert.ok(Math.abs(g.x - 12.25) < 1e-9 && Math.abs(g.y - 7.5) < 1e-9);
  const r = new Float64Array(4);
  boxRect(1, 2, 0, 3, 5, 2.7, r);
  for (const x of [1, 3]) for (const y of [2, 5]) for (const z of [0, 2.7]) {
    assert.ok(isoU(x, y) >= r[0] - 1e-9 && isoU(x, y) <= r[2] + 1e-9 && isoV(x, y, z) >= r[1] - 1e-9 && isoV(x, y, z) <= r[3] + 1e-9);
  }
});

test('pairwise rule: the box on the camera side of a separating plane is in front', () => {
  const B = new Float64Array([0, 0, 0, 1, 1, 1, 2, 0, 0, 3, 1, 1]);
  assert.equal(compareBoxes(B, 0, 6), -1);
  assert.equal(compareBoxes(B, 6, 0), 1);
  const C = new Float64Array([0, 0, 0, 1, 1, 1, 0.5, 0.5, 0.5, 1.5, 1.5, 1.5]);
  assert.equal(compareBoxes(C, 0, 6), 0, 'intersecting');
});

test('character against a wall, from all four sides', () => {
  const wallX = [5, 5.97, 0, 6, 6.03, 2.7]; // wall along x at y=6
  const wallY = [5.97, 5, 0, 6.03, 6, 2.7]; // wall along y at x=6
  const ch = (x, y) => [x - 0.24, y - 0.24, 0, x + 0.24, y + 0.24, 1.5];
  assert.deepEqual(sortBoxes([wallX, ch(5.5, 5.6)]), [1, 0], 'north of the x-wall: behind it');
  assert.deepEqual(sortBoxes([wallX, ch(5.5, 6.4)]), [0, 1], 'south of the x-wall: in front');
  assert.deepEqual(sortBoxes([wallY, ch(5.6, 5.5)]), [1, 0], 'west of the y-wall: behind');
  assert.deepEqual(sortBoxes([wallY, ch(6.4, 5.5)]), [0, 1], 'east of the y-wall: in front');
  // The case a tile-by-tile painter gets wrong: just past the end of a wall, south-west of its corner.
  assert.deepEqual(sortBoxes([[6, 5.97, 0, 7, 6.03, 2.7], ch(5.9, 6.3)]), [0, 1]);
});

test('character all round a two-tile bed (multi-tile furniture)', () => {
  const bed = [5, 5, 0, 7, 6, 0.55];
  const ch = (x, y) => [x - 0.24, y - 0.24, 0, x + 0.24, y + 0.24, 1.5];
  assert.deepEqual(sortBoxes([bed, ch(5.5, 6.5)]), [0, 1], 'south of the left half: in front of the whole bed');
  assert.deepEqual(sortBoxes([bed, ch(6.5, 4.5)]), [1, 0], 'north: behind');
  assert.deepEqual(sortBoxes([bed, ch(4.5, 5.5)]), [1, 0], 'west: behind');
  assert.deepEqual(sortBoxes([bed, ch(7.5, 5.5)]), [0, 1], 'east: in front');
});

test('random scenes agree with ray-cast ground truth everywhere they overlap', () => {
  const rng = createRng('depth');
  let checks = 0;
  for (let scene = 0; scene < 60; scene++) {
    const boxes = [];
    while (boxes.length < 14) {
      const x0 = nextFloat(rng) * 8, y0 = nextFloat(rng) * 8, z0 = nextFloat(rng) < 0.7 ? 0 : nextFloat(rng) * 2;
      const thin = nextFloat(rng) < 0.4;
      const w = thin ? (nextFloat(rng) < 0.5 ? 0.06 : 0.3 + nextFloat(rng) * 3) : 0.2 + nextFloat(rng) * 2;
      const d = thin && w < 0.1 ? 0.3 + nextFloat(rng) * 3 : thin ? 0.06 : 0.2 + nextFloat(rng) * 2;
      const b = [x0, y0, z0, x0 + w, y0 + d, z0 + 0.1 + nextFloat(rng) * 2.8];
      if (!boxes.some((o) => intersects(o, b))) boxes.push(b);
    }
    const order = sortBoxes(boxes);
    const pos = new Map(order.map((idx, k) => [idx, k]));
    assert.equal(order.length, boxes.length);
    const ra = new Float64Array(4), rb = new Float64Array(4);
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        boxRect(...boxes[i], ra); boxRect(...boxes[j], rb);
        const u0 = Math.max(ra[0], rb[0]), u1 = Math.min(ra[2], rb[2]), v0 = Math.max(ra[1], rb[1]), v1 = Math.min(ra[3], rb[3]);
        if (u0 >= u1 || v0 >= v1) continue;
        for (let s = 0; s < 40; s++) {
          const u = u0 + (u1 - u0) * nextFloat(rng), v = v0 + (v1 - v0) * nextFloat(rng);
          const ti = rayExit(boxes[i], u, v), tj = rayExit(boxes[j], u, v);
          if (ti === null || tj === null) continue;
          checks++;
          const iFront = ti > tj;
          assert.equal(pos.get(i) > pos.get(j), iFront, 'scene ' + scene + ' boxes ' + i + ',' + j);
        }
      }
    }
  }
  assert.ok(checks > 2000, 'enough real overlaps were checked: ' + checks);
});

test('sorter grows past its starting capacity and handles empty input', () => {
  const s = new DepthSorter(2);
  assert.equal(s.sort().length, 0);
  for (let i = 0; i < 300; i++) s.add(i, 0, 0, i + 0.5, 1, 1, (i - 1) * 32, -32, (i + 0.5) * 32, (i + 1.5) * 16);
  assert.equal(s.sort().length, 300);
});
