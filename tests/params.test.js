import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseParams } from '../src/core/params.js';

test('URL parameters for reproducing situations', () => {
  assert.deepEqual(parseParams('?seed=abc&debug=1&scenario=night&mute=1'),
    { seed: 'abc', debug: true, scenario: 'night', mute: true, zombies: null, placeholders: 0 });
  assert.deepEqual(parseParams(''), { seed: null, debug: false, scenario: null, mute: false, zombies: null, placeholders: 0 });
  assert.equal(parseParams('?seed=%20%20').seed, null);
  assert.equal(parseParams('?seed=' + 'x'.repeat(200)).seed.length, 64);
});

test('zombie and placeholder counts are whole numbers from 0 to 400', () => {
  assert.equal(parseParams('?zombies=8').zombies, 8);
  assert.equal(parseParams('?zombies=0').zombies, 0);
  assert.equal(parseParams('?zombies=9999').zombies, 400);
  assert.equal(parseParams('?zombies=-3').zombies, 0);
  assert.equal(parseParams('?zombies=lots').zombies, null);
  assert.equal(parseParams('?zombies=2.7').zombies, 2);
  assert.equal(parseParams('?placeholders=150').placeholders, 150);
  assert.equal(parseParams('?placeholders=abc').placeholders, 0);
});

test('?loot= picks plentiful, normal or scarce loot, and ignores anything else', () => {
  assert.equal(parseParams('?loot=scarce').loot, 'scarce');
  assert.equal(parseParams('?loot=Plentiful').loot, 'plentiful');
  assert.equal(parseParams('?loot=lots').loot, undefined);
  assert.equal(parseParams('').loot, undefined);
});
