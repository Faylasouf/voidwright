import assert from 'node:assert/strict';
import test from 'node:test';
import * as quat from '../../engine/math/quat.js';

function closeTo(a, b, eps = 1e-5) {
  assert.ok(Math.abs(a - b) <= eps, `expected ${a} to be within ${eps} of ${b}`);
}

function assertVec(actual, expected) {
  for (let index = 0; index < 3; index += 1) closeTo(actual[index], expected[index]);
}

function assertQuat(actual, expected) {
  for (let index = 0; index < 4; index += 1) closeTo(actual[index], expected[index]);
}

test('quaternion functions work with both typed-array precisions and return output arrays', () => {
  for (const Vector of [Float32Array, Float64Array]) {
    const out = new Vector(4);
    assert.equal(quat.identity(out), out);
    assertQuat(out, [0, 0, 0, 1]);

    const yaw = new Vector(4);
    assert.equal(quat.fromAxisAngle(yaw, [0, 1, 0], Math.PI / 2), yaw);
    const rotated = new Vector(3);
    assert.equal(quat.rotateVec3(rotated, yaw, [1, 0, 0]), rotated);
    assertVec(rotated, [0, 0, -1]);

    assert.equal(quat.fromAxisAngle(out, [0, 2, 0], Math.PI / 2), out);
    assertQuat(out, yaw);
    assert.equal(quat.fromAxisAngle(out, [0, 0, 0], 1), out);
    assertQuat(out, [0, 0, 0, 1]);

    assert.equal(quat.fromEuler(out, 0, 0, Math.PI / 2), out);
    assert.equal(quat.rotateVec3(rotated, out, [1, 0, 0]), rotated);
    assertVec(rotated, [0, 1, 0]);

    assert.equal(quat.multiply(out, yaw, [0, 0, 0, 1]), out);
    assertQuat(out, yaw);
    assert.equal(quat.normalize(out, [0, 0, 0, 2]), out);
    assertQuat(out, [0, 0, 0, 1]);
    assert.equal(quat.normalize(out, [0, 0, 0, 0]), out);
    assertQuat(out, [0, 0, 0, 1]);

    const halfTurn = new Vector(4);
    assert.equal(quat.slerp(halfTurn, [0, 0, 0, 1], yaw, 0.5), halfTurn);
    assert.equal(quat.rotateVec3(rotated, halfTurn, [1, 0, 0]), rotated);
    assertVec(rotated, [Math.SQRT1_2, 0, -Math.SQRT1_2]);

    const matrix = new Float64Array(16);
    assert.equal(quat.toMat4(matrix, yaw), matrix);
    closeTo(matrix[0], 0);
    closeTo(matrix[2], -1);
    closeTo(matrix[8], 1);
    closeTo(matrix[10], 0);
  }
});

test('quaternion output operations support out === a', () => {
  const value = new Float64Array([0, 0, 0, 1]);
  assert.equal(quat.multiply(value, value, [0, 0, 0, 1]), value);
  assertQuat(value, [0, 0, 0, 1]);
  assert.equal(quat.normalize(value, value), value);
  assertQuat(value, [0, 0, 0, 1]);
});