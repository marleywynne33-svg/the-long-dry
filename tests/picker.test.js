// What the mouse points at (src/ui/picker.js): the first thing the line of sight meets.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rayBoxFront } from '../src/ui/picker.js';

const toUV = (x, y, z) => [(x - y) * 32, (x + y) * 16 - z * 32];

test('the line of sight through a point on a box top meets that box first', () => {
  const [u, v] = toUV(10.5, 10.5, 1);
  assert.equal(rayBoxFront(u, v, [10, 10, 11, 11], 0, 1), 21 + 1);
  assert.equal(rayBoxFront(u + 300, v, [10, 10, 11, 11], 0, 1), -Infinity, 'misses a box off to the side');
});

test('of two cupboards side by side, the one drawn under the mouse wins, not simply the one further east', () => {
  // Two 1 x 0.6 m cupboards, 0.9 m high, along x; the mouse on the front face of the western one.
  const west = [3, 0, 4, 0.6], east = [4, 0, 5, 0.6];
  const [u, v] = toUV(3.5, 0.6, 0.45);
  const w = rayBoxFront(u, v, west, 0, 0.9), e = rayBoxFront(u, v, east, 0, 0.9);
  assert.ok(w > e, `west ${w} should be nearer than east ${e}`);
  // And on the top of the eastern one, the eastern one wins.
  const [u2, v2] = toUV(4.5, 0.3, 0.9);
  assert.ok(rayBoxFront(u2, v2, east, 0, 0.9) > rayBoxFront(u2, v2, west, 0, 0.9));
});

test('a tall wardrobe in front hides a low box behind it', () => {
  const front = [5, 5, 6, 6], behind = [4, 4, 5, 5];
  const [u, v] = toUV(5.5, 5.5, 1.5);
  assert.ok(rayBoxFront(u, v, front, 0, 2) > rayBoxFront(u, v, behind, 0, 0.8));
});
