import assert from 'node:assert/strict';
import test from 'node:test';
import { RingAverage, now } from '../../engine/core/timing.js';

test('now returns a finite monotonic timestamp in milliseconds', () => {
  const earlier = now();
  const later = now();
  assert.ok(Number.isFinite(earlier));
  assert.ok(later >= earlier);
});

test('RingAverage tracks available samples and wraps its fixed buffer', () => {
  const average = new RingAverage(3);
  assert.equal(average.average, 0);
  assert.equal(average.count, 0);

  average.add(2);
  assert.equal(average.average, 2);
  average.add(4);
  assert.equal(average.average, 3);
  average.add(6);
  assert.equal(average.average, 4);
  average.add(8);
  assert.equal(average.average, 6);
  assert.equal(average.count, 3);
});

test('RingAverage rejects invalid capacity and samples', () => {
  assert.throws(() => new RingAverage(0), /positive integer/);
  const average = new RingAverage(2);
  assert.throws(() => average.add(Number.NaN), /sample must be finite/);
});