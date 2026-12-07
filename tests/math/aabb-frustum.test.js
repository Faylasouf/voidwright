import assert from 'node:assert/strict';
import test from 'node:test';
import * as aabb from '../../engine/math/aabb.js';
import * as frustum from '../../engine/math/frustum.js';
import * as mat4 from '../../engine/math/mat4.js';

function closeTo(a, b, eps = 1e-5) {
  assert.ok(Math.abs(a - b) <= eps, `expected ${a} to be within ${eps} of ${b}`);
}

function assertValues(actual, expected) {
  for (let index = 0; index < expected.length; index += 1) closeTo(actual[index], expected[index]);
}

test('AABB functions handle packed points, merges, transforms, predicates and spheres', () => {
  for (const Vector of [Float32Array, Float64Array]) {
    const box = new Vector(6);
    assert.equal(aabb.fromPoints(box, [1, 2, 3, -1, 4, 0, 5, -2, 7]), box);
    assertValues(box, [-1, -2, 0, 5, 4, 7]);

    const merged = new Vector(6);
    assert.equal(aabb.merge(merged, box, [0, -5, 2, 8, 1, 9]), merged);
    assertValues(merged, [-1, -5, 0, 8, 4, 9]);
    assert.equal(aabb.fromPoints(merged, []), merged);
    assertValues(merged, [0, 0, 0, 0, 0, 0]);

    assert.equal(aabb.fromPoints(box, [-1, -1, -1, 1, 1, 1]), box);
    const matrix = new Float64Array(16);
    mat4.identity(matrix);
    mat4.translate(matrix, matrix, [3, 4, 5]);
    assert.equal(aabb.transform(merged, box, matrix), merged);
    assertValues(merged, [2, 3, 4, 4, 5, 6]);
    assert.equal(aabb.containsPoint(box, [1, 0, -1]), true);
    assert.equal(aabb.containsPoint(box, [1.01, 0, 0]), false);
    assert.equal(aabb.intersects(box, [1, 1, 1, 2, 2, 2]), true);
    assert.equal(aabb.intersects(box, [2, 2, 2, 3, 3, 3]), false);

    const centerRadius = new Float64Array(4);
    assert.equal(aabb.centerAndRadius(centerRadius, box), centerRadius);
    assertValues(centerRadius, [0, 0, 0, Math.sqrt(3)]);
  }
});

test('frustum sphere tests include inside, outside and straddling cases', () => {
  const projection = new Float64Array(16);
  const planes = new Float64Array(24);
  assert.equal(mat4.perspective(projection, Math.PI / 2, 1, 1, 100), projection);
  assert.equal(frustum.fromViewProj(planes, projection), planes);
  assert.equal(frustum.testSphere(planes, 0, 0, -10, 1), true);
  assert.equal(frustum.testSphere(planes, 0, 0, 10, 1), false);
  assert.equal(frustum.testSphere(planes, 0, 0, -200, 1), false);
  assert.equal(frustum.testSphere(planes, 50, 0, -10, 1), false);
  assert.equal(frustum.testSphere(planes, 10, 0, -10, 1), true);
});

test('frustum AABB tests classify contained and outside boxes', () => {
  const projection = new Float32Array(16);
  const planes = new Float32Array(24);
  mat4.perspective(projection, Math.PI / 2, 1, 1, 100);
  frustum.fromViewProj(planes, projection);
  assert.equal(frustum.testAabb(planes, [-1, -1, -11, 1, 1, -9]), true);
  assert.equal(frustum.testAabb(planes, [49, -1, -11, 51, 1, -9]), false);
});