import assert from 'node:assert/strict';
import test from 'node:test';
import { createStepper } from '../../engine/app/stepper.js';

test('fixed steps settle to approximately 60 steps over 60 frames', () => {
  const stepper = createStepper({ stepSec: 1 / 60, maxDtSec: 0.05, maxSteps: 5 });
  let totalSteps = 0;
  for (let frame = 0; frame < 60; frame += 1) totalSteps += stepper.advance(1 / 60);
  assert.ok(totalSteps >= 59 && totalSteps <= 61);
});

test('large dt is clamped and a frame never exceeds maxSteps', () => {
  const stepper = createStepper({ stepSec: 0.01, maxDtSec: 0.2, maxSteps: 3 });
  assert.equal(stepper.advance(10), 3);
  assert.equal(stepper.advance(0), 3);
  assert.equal(stepper.advance(0), 3);
  assert.equal(stepper.advance(0), 3);
  assert.equal(stepper.advance(0), 3);
  assert.equal(stepper.advance(0), 3);
  assert.equal(stepper.advance(0), 2);
});

test('zero, negative and NaN dt are harmless and return numeric step counts', () => {
  const stepper = createStepper();
  assert.equal(stepper.advance(0), 0);
  assert.equal(stepper.advance(-1), 0);
  assert.equal(stepper.advance(Number.NaN), 0);
  const result = stepper.advance(1 / 60);
  assert.equal(typeof result, 'number');
  assert.ok(result === 0 || result === 1);
});