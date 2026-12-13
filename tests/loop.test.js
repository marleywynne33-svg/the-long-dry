import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLoop } from '../src/core/loop.js';

function makeLoop(speed = 1) {
  const calls = { steps: 0, renders: [] };
  let s = speed;
  const loop = createLoop({
    stepDt: 1 / 30, maxCatchUpSteps: 5, maxFrameSeconds: 0.25,
    getSpeed: () => s, step: () => { calls.steps++; }, render: (a) => calls.renders.push(a),
    now: () => 0, requestFrame: () => {},
  });
  return { loop, calls, setSpeed: (v) => { s = v; } };
}

test('fixed steps at 30 Hz with interpolation alpha', () => {
  const { loop, calls } = makeLoop();
  for (let i = 0; i < 60; i++) loop.tick(1 / 60);
  assert.ok(calls.steps >= 29 && calls.steps <= 30, 'steps ' + calls.steps);
  for (const a of calls.renders) assert.ok(a >= 0 && a <= 1);
});

test('catch-up is capped at 5 steps per frame and leftover time is dropped', () => {
  const { loop, calls } = makeLoop();
  const r = loop.tick(0.25);
  assert.equal(r.steps, 5);
  assert.ok(loop.stats.dropped > 0);
  const r2 = loop.tick(1 / 60);
  assert.ok(r2.steps <= 1);
  assert.equal(calls.renders.length, 2);
});

test('paused runs no steps but still renders; fast-forward runs more steps', () => {
  const { loop, calls, setSpeed } = makeLoop(0);
  loop.tick(1 / 60);
  assert.equal(calls.steps, 0);
  assert.equal(calls.renders.length, 1);
  setSpeed(20);
  let total = 0;
  for (let i = 0; i < 60; i++) total += loop.tick(1 / 60).steps;
  assert.ok(total >= 590 && total <= 601, '20x for one second ' + total);
});

test('fast-forward never turns one slow frame into a long burst of steps', () => {
  const { loop, setSpeed } = makeLoop(20);
  setSpeed(20);
  assert.equal(loop.tick(0.25).steps, 24, '5 catch-up steps plus the 19 extra a 30 fps frame needs at 20x');
  setSpeed(5);
  assert.equal(loop.tick(0.25).steps, 9);
  setSpeed(20);
  let total = 0;
  for (let i = 0; i < 30; i++) total += loop.tick(1 / 30).steps;
  assert.ok(total >= 595 && total <= 601, '20x holds at 30 fps: ' + total);
});

test('an error inside a frame stops the loop and is reported', () => {
  let reported = null, frameCb = null;
  const loop = createLoop({
    stepDt: 1 / 30, maxCatchUpSteps: 5, maxFrameSeconds: 0.25, getSpeed: () => 1,
    step: () => { throw new Error('boom'); }, render: () => {}, now: (() => { let t = 0; return () => (t += 100); })(),
    requestFrame: (cb) => { frameCb = cb; }, onError: (e) => { reported = e; },
  });
  loop.start();
  frameCb(0); frameCb(0);
  assert.equal(reported && reported.message, 'boom');
  assert.equal(loop.isRunning(), false);
});
