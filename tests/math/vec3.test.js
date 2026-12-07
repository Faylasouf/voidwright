import assert from 'node:assert/strict';
import test from 'node:test';
import * as vec3 from '../../engine/math/vec3.js';

function closeTo(a, b, eps = 1e-5) {
  assert.ok(Math.abs(a - b) <= eps, `expected ${a} to be within ${eps} of ${b}`);
}

function assertVec(actual, expected, eps = 1e-5) {
  for (let index = 0; index < 3; index += 1) closeTo(actual[index], expected[index], eps);
}

test('vec3 functions work with Float32Array and Float64Array and return output arrays', () => {
  for (const Vector of [Float32Array, Float64Array]) {
    const out = new Vector(3);
    const a = new Vector([1, 2, 3]);
    const b = new Vector([4, 5, 6]);
    assert.equal(vec3.set(out, 7, 8, 9), out);
    assertVec(out, [7, 8, 9]);
    assert.equal(vec3.copy(out, a), out);
    assertVec(out, [1, 2, 3]);
    assert.equal(vec3.add(out, a, b), out);
    assertVec(out, [5, 7, 9]);
    assert.equal(vec3.sub(out, b, a), out);
    assertVec(out, [3, 3, 3]);
    assert.equal(vec3.scale(out, a, 2), out);
    assertVec(out, [2, 4, 6]);
    assert.equal(vec3.scaleAndAdd(out, a, b, 2), out);
    assertVec(out, [9, 12, 15]);
    assert.equal(vec3.dot(a, b), 32);
    assert.equal(vec3.cross(out, [1, 0, 0], [0, 1, 0]), out);
    assertVec(out, [0, 0, 1]);
    closeTo(vec3.length(new Vector([3, 4, 0])), 5);
    closeTo(vec3.distance(a, b), Math.sqrt(27));
    assert.equal(vec3.normalize(out, new Vector([0, 3, 4])), out);
    assertVec(out, [0, 0.6, 0.8]);
    assert.equal(vec3.normalize(out, new Vector(3)), out);
    assertVec(out, [0, 0, 0]);
    assert.equal(vec3.lerp(out, a, b, 0.5), out);
    assertVec(out, [2.5, 3.5, 4.5]);
    assert.equal(vec3.transformMat4(out, [1, 2, 3], [
      1, 0, 0, 0,
      0, 1, 0, 0,
      0, 0, 1, 0,
      4, 5, 6, 1,
    ]), out);
    assertVec(out, [5, 7, 9]);
  }
});

test('vec3 cross and zero normalization match independent anchors', () => {
  const out = new Float64Array(3);
  vec3.cross(out, [1, 0, 0], [0, 1, 0]);
  assertVec(out, [0, 0, 1]);
  vec3.normalize(out, [0, 0, 0]);
  assertVec(out, [0, 0, 0]);
});

test('vec3 output operations support out === a', () => {
  const value = new Float64Array([2, 4, 6]);
  assert.equal(vec3.add(value, value, [1, 1, 1]), value);
  assertVec(value, [3, 5, 7]);
  assert.equal(vec3.sub(value, value, [1, 2, 3]), value);
  assertVec(value, [2, 3, 4]);
  assert.equal(vec3.scale(value, value, 2), value);
  assertVec(value, [4, 6, 8]);
  assert.equal(vec3.normalize(value, value), value);
  assertVec(value, [4 / Math.sqrt(116), 6 / Math.sqrt(116), 8 / Math.sqrt(116)]);
});