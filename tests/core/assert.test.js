import assert from 'node:assert/strict';
import test from 'node:test';
import { assert as check, assertFinite, assertRange } from '../../engine/core/assert.js';

test('assert passes and throws with the supplied message', () => {
  assert.doesNotThrow(() => check(true, 'expected true'));
  assert.throws(() => check(false, 'expected true'), { name: 'Error', message: 'expected true' });
});

test('assertFinite accepts finite values and names invalid values', () => {
  assert.doesNotThrow(() => assertFinite(12.5, 'speed'));
  assert.throws(() => assertFinite(Number.NaN, 'speed'), /speed.*finite.*NaN/);
  assert.throws(() => assertFinite(Number.POSITIVE_INFINITY, 'distance'), /distance.*finite/);
});

test('assertRange uses an inclusive range and reports its expected bounds', () => {
  assert.doesNotThrow(() => assertRange(-1, -1, 1, 'exposure'));
  assert.doesNotThrow(() => assertRange(1, -1, 1, 'exposure'));
  assert.throws(() => assertRange(-1.01, -1, 1, 'exposure'), /exposure.*\[-1, 1\]/);
  assert.throws(() => assertRange(Number.NaN, -1, 1, 'exposure'), /exposure.*\[-1, 1\]/);
});