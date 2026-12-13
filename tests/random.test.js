import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRng, nextFloat, nextU32, int, getState, setState, hashString, hash2, hashFloat, valueNoise, chance, pick } from '../src/core/random.js';

test('same seed gives the same sequence; different seeds differ', () => {
  const a = createRng('carrow'), b = createRng('carrow'), c = createRng('creek');
  const sa = Array.from({ length: 50 }, () => nextU32(a));
  const sb = Array.from({ length: 50 }, () => nextU32(b));
  const sc = Array.from({ length: 50 }, () => nextU32(c));
  assert.deepEqual(sa, sb);
  assert.notDeepEqual(sa, sc);
});

test('numeric and text seeds both work and stay unsigned', () => {
  const r = createRng(12345);
  for (let i = 0; i < 1000; i++) {
    const v = nextU32(r);
    assert.ok(Number.isInteger(v) && v >= 0 && v < 2 ** 32);
  }
});

test('floats fall in [0,1) and are roughly uniform', () => {
  const r = createRng('uniform');
  const bins = new Array(10).fill(0);
  for (let i = 0; i < 100000; i++) {
    const f = nextFloat(r);
    assert.ok(f >= 0 && f < 1);
    bins[Math.floor(f * 10)]++;
  }
  for (const b of bins) assert.ok(b > 9300 && b < 10700, 'bin count ' + b);
});

test('int covers its inclusive range; chance and pick behave', () => {
  const r = createRng('ints');
  const seen = new Set();
  for (let i = 0; i < 2000; i++) seen.add(int(r, 3, 7));
  assert.deepEqual([...seen].sort(), [3, 4, 5, 6, 7]);
  let hits = 0;
  for (let i = 0; i < 10000; i++) if (chance(r, 0.25)) hits++;
  assert.ok(hits > 2300 && hits < 2700);
  assert.ok(['a', 'b'].includes(pick(r, ['a', 'b'])));
});

test('state round-trips exactly (needed for saves)', () => {
  const r = createRng('save me');
  for (let i = 0; i < 37; i++) nextU32(r);
  const s = getState(r);
  const ahead = Array.from({ length: 20 }, () => nextU32(r));
  const r2 = createRng('other');
  setState(r2, JSON.parse(JSON.stringify(s)));
  assert.deepEqual(Array.from({ length: 20 }, () => nextU32(r2)), ahead);
  assert.throws(() => setState(r2, [1, 2]));
});

test('stateless hashes are repeatable and spread out', () => {
  assert.equal(hashString('abc'), hashString('abc'));
  assert.notEqual(hashString('abc'), hashString('abd'));
  assert.equal(hash2(3, 4, 9), hash2(3, 4, 9));
  assert.notEqual(hash2(3, 4, 9), hash2(4, 3, 9));
  const f = hashFloat(10, 20, 1);
  assert.ok(f >= 0 && f < 1);
  const n = valueNoise(3.3, 7.7, 5);
  assert.ok(n >= 0 && n < 1);
  assert.ok(Math.abs(valueNoise(3.30, 7.7, 5) - valueNoise(3.31, 7.7, 5)) < 0.05, 'noise is smooth');
});
