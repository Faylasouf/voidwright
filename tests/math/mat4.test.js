import assert from 'node:assert/strict';
import test from 'node:test';
import * as mat4 from '../../engine/math/mat4.js';
import * as quat from '../../engine/math/quat.js';
import * as vec3 from '../../engine/math/vec3.js';

function closeTo(a, b, eps = 1e-5) {
  assert.ok(Math.abs(a - b) <= eps, `expected ${a} to be within ${eps} of ${b}`);
}

function assertMat(actual, expected) {
  for (let index = 0; index < 16; index += 1) closeTo(actual[index], expected[index]);
}

test('mat4 constructors and transforms return output arrays for both precisions', () => {
  for (const Matrix of [Float32Array, Float64Array]) {
    const out = new Matrix(16);
    const unit = new Matrix(16);
    mat4.identity(unit);
    assert.equal(mat4.identity(out), out);
    assertMat(out, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    assert.equal(mat4.copy(out, unit), out);
    assertMat(out, unit);

    assert.equal(mat4.translate(out, unit, [1, 2, 3]), out);
    assertMat(out, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 2, 3, 1]);
    assert.equal(mat4.scale(out, unit, [2, 3, 4]), out);
    assertMat(out, [2, 0, 0, 0, 0, 3, 0, 0, 0, 0, 4, 0, 0, 0, 0, 1]);
    assert.equal(mat4.transpose(out, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]), out);
    assertMat(out, [1, 5, 9, 13, 2, 6, 10, 14, 3, 7, 11, 15, 4, 8, 12, 16]);
  }
});

test('mat4 multiply aliases inputs and invert restores a non-trivial matrix', () => {
  const matrix = new Float64Array(16);
  const rotation = new Float64Array(4);
  quat.fromAxisAngle(rotation, [0, 1, 0], Math.PI / 3);
  mat4.compose(matrix, [3, -2, 5], rotation, [2, 3, 4]);
  const original = new Float64Array(matrix);
  const identity = new Float64Array(16);
  mat4.identity(identity);
  assert.equal(mat4.multiply(matrix, matrix, identity), matrix);
  assertMat(matrix, original);

  const inverse = new Float64Array(16);
  assert.equal(mat4.invert(inverse, matrix), inverse);
  const product = new Float64Array(16);
  assert.equal(mat4.multiply(product, inverse, matrix), product);
  assertMat(product, identity);
  assert.equal(mat4.invert(inverse, new Float64Array(16)), null);
});

test('mat4 perspective matches the independent WebGL projection anchor', () => {
  const projection = new Float64Array(16);
  assert.equal(mat4.perspective(projection, Math.PI / 2, 1, 1, 100), projection);
  assertMat(projection, [
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, -101 / 99, -1,
    0, 0, -200 / 99, 0,
  ]);
});

test('mat4 compose and lookAt produce the expected point transforms', () => {
  const matrix = new Float64Array(16);
  const rotation = new Float64Array(4);
  const point = new Float64Array(3);
  quat.identity(rotation);
  assert.equal(mat4.compose(matrix, [1, 2, 3], rotation, [2, 2, 2]), matrix);
  assertVec3(vec3.transformMat4(point, [1, 1, 1], matrix), [3, 4, 5]);

  assert.equal(mat4.lookAt(matrix, [0, 0, 5], [0, 0, 0], [0, 1, 0]), matrix);
  assertVec3(vec3.transformMat4(point, [0, 0, 0], matrix), [0, 0, -5]);
});

test('mat4 fromQuat matches its quaternion rotation', () => {
  const rotation = new Float64Array(4);
  quat.fromAxisAngle(rotation, [0, 1, 0], Math.PI / 2);
  const matrix = new Float64Array(16);
  assert.equal(mat4.fromQuat(matrix, rotation), matrix);
  const transformed = new Float64Array(3);
  vec3.transformMat4(transformed, [1, 0, 0], matrix);
  assertVec3(transformed, [0, 0, -1]);
});

function assertVec3(actual, expected) {
  for (let index = 0; index < 3; index += 1) closeTo(actual[index], expected[index]);
}