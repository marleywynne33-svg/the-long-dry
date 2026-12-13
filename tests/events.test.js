import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBus } from '../src/core/events.js';

test('handlers run in order with payload; off and once work', () => {
  const bus = createBus();
  const log = [];
  const off = bus.on('x', (p) => log.push('a' + p));
  bus.on('x', (p) => log.push('b' + p));
  bus.once('x', (p) => log.push('once' + p));
  bus.emit('x', 1);
  bus.emit('x', 2);
  off();
  bus.emit('x', 3);
  assert.deepEqual(log, ['a1', 'b1', 'once1', 'a2', 'b2', 'b3']);
  assert.equal(bus.count('x'), 1);
  bus.emit('nobody-listens', 1);
});

test('a handler can unsubscribe another during delivery without breaking the loop', () => {
  const bus = createBus();
  const log = [];
  let offB = null;
  bus.on('e', () => { log.push('a'); offB(); });
  offB = bus.on('e', () => log.push('b'));
  bus.emit('e');
  bus.emit('e');
  assert.deepEqual(log, ['a', 'b', 'a']);
});
