import assert from 'node:assert/strict';
import test from 'node:test';

import { createBox, createCubeSphere } from '../../engine/gfx/primitives.js';

test('createCubeSphere generates unit-length vertices and valid u16 indices for detail 1..4', () => {
  for (let detail = 1; detail <= 4; detail += 1) {
    const mesh = createCubeSphere(detail);
    assert.ok(mesh.positions instanceof Float32Array);
    assert.ok(mesh.normals instanceof Float32Array);
    assert.ok(mesh.indices instanceof Uint16Array);
    assert.ok(mesh.vertexCount <= 65535);
    assert.equal(mesh.indexCount % 3, 0);

    for (let i = 0; i < mesh.vertexCount; i += 1) {
      const x = mesh.positions[i * 3];
      const y = mesh.positions[i * 3 + 1];
      const z = mesh.positions[i * 3 + 2];
      assert.ok(Math.abs(Math.hypot(x, y, z) - 1) < 1e-5);
    }
    for (let i = 0; i < mesh.indexCount; i += 1) {
      assert.ok(mesh.indices[i] < mesh.vertexCount);
    }
  }
});

test('createBox generates 24 vertices and 36 indices', () => {
  const box = createBox();
  assert.equal(box.vertexCount, 24);
  assert.equal(box.indexCount, 36);
});
