import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { createClock, advanceClock, formatClock, formatDate, dayNumber, hourOfDay, setSpeed, togglePause, dropToNormalSpeed, speedMultiplier, daylight, airTemperature, goldenHour } from '../src/core/time.js';

const T = (await loadData()).files.time;

test('starts at 07:00 on 14 January, day 1, at 1x', () => {
  const c = createClock(T);
  assert.equal(formatClock(c), '07:00');
  assert.equal(formatDate(c, T), '14 Jan');
  assert.equal(dayNumber(c), 1);
  assert.equal(speedMultiplier(c, T), 1);
});

test('one real second is one game minute; a day is 24 real minutes', () => {
  const c = createClock(T);
  for (let i = 0; i < 30; i++) advanceClock(c, 1 / 30, T);
  assert.equal(formatClock(c), '07:01');
  advanceClock(c, 24 * 60, T);
  assert.equal(formatClock(c), '07:01');
  assert.equal(dayNumber(c), 2);
  assert.equal(formatDate(c, T), '15 Jan');
});

test('dates roll over month ends', () => {
  const c = createClock(T);
  c.minutes += 1440 * 18; // 14 Jan + 18 days
  assert.equal(formatDate(c, T), '1 Feb');
});

test('speeds: pause toggles back to the previous speed; drop to 1x only from fast-forward', () => {
  const c = createClock(T);
  setSpeed(c, 3, T);
  assert.equal(speedMultiplier(c, T), 20);
  assert.equal(togglePause(c), true);
  assert.equal(speedMultiplier(c, T), 0);
  assert.equal(togglePause(c), false);
  assert.equal(speedMultiplier(c, T), 20);
  assert.equal(dropToNormalSpeed(c), true);
  assert.equal(speedMultiplier(c, T), 1);
  assert.equal(dropToNormalSpeed(c), false);
  togglePause(c);
  assert.equal(dropToNormalSpeed(c), false, 'paused stays paused');
  setSpeed(c, 99, T);
  assert.equal(c.speedIndex, T.speeds.length - 1);
});

test('daylight is full at noon, zero at midnight, and smooth at dusk', () => {
  assert.equal(daylight(12, T), 1);
  assert.equal(daylight(0, T), 0);
  const d = daylight(T.sunsetHour, T);
  assert.ok(d > 0.3 && d < 0.7);
  let prev = daylight(17, T);
  for (let h = 17; h < 23; h += 0.05) { const v = daylight(h, T); assert.ok(v <= prev + 1e-9); assert.ok(Math.abs(v - prev) < 0.1); prev = v; }
  assert.ok(goldenHour(T.sunsetHour, T) > 0.9 && goldenHour(12, T) === 0);
});

test('air temperature: summer peaks 38-44 C mid-afternoon, cool before dawn, continuous', () => {
  const c = createClock(T);
  let prev = null;
  for (let day = 0; day < 6; day++) {
    let max = -99, min = 99;
    for (let m = 0; m < 1440; m += 5) {
      c.minutes = day * 1440 + m;
      const t = airTemperature(c, T, 42);
      max = Math.max(max, t); min = Math.min(min, t);
      if (prev !== null) assert.ok(Math.abs(t - prev) < 1, 'no jumps');
      prev = t;
    }
    assert.ok(max >= T.climate.peakMin - 0.01 && max <= T.climate.peakMax + 0.01, 'peak ' + max);
    assert.ok(min >= T.climate.lowMin - 0.01 && min <= T.climate.lowMax + 4, 'low ' + min);
  }
  c.minutes = 15.5 * 60;
  const afternoon = airTemperature(c, T, 1);
  c.minutes = 5.5 * 60;
  assert.ok(afternoon > airTemperature(c, T, 1) + 10);
  assert.ok(hourOfDay(c) === 5.5);
});
