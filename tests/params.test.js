import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseParams } from '../src/core/params.js';

test('URL parameters for reproducing situations', () => {
  assert.deepEqual(parseParams('?seed=abc&debug=1&scenario=night&mute=1'), { seed: 'abc', debug: true, scenario: 'night', mute: true });
  assert.deepEqual(parseParams(''), { seed: null, debug: false, scenario: null, mute: false });
  assert.equal(parseParams('?seed=%20%20').seed, null);
  assert.equal(parseParams('?seed=' + 'x'.repeat(200)).seed.length, 64);
});
