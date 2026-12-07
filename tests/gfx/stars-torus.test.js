import assert from 'node:assert/strict';
import test from 'node:test';

import { createTorus } from '../../engine/gfx/primitives.js';
import { generateStarfieldData } from '../../engine/gfx/stars.js';
import { HOME_NEBULA_WORLD } from '../../engine/world/starter-world.js';
import { assertValidWorld } from '../../engine/world/validate.js';

test('starfield generation is deterministic for a fixed seed and respects shell radii', () => {
  const a = generateStarfieldData(HOME_NEBULA_WORLD.stars);
  const b = generateStarfieldData(HOME_NEBULA_WORLD.stars);
  assert.equal(a.count, 6000);
  assert.deepEqual(a.data, b.data);

  for (let i = 0; i < 200; i += 1) {
    const off = i * 8;
    const dist = Math.hypot(a.data[off], a.data[off + 1], a.data[off + 2]);
    assert.ok(dist >= HOME_NEBULA_WORLD.stars.minRadius - 1e-2);
    assert.ok(dist <= HOME_NEBULA_WORLD.stars.maxRadius + 1e-2);
  }
});

test('createTorus generates valid u16 indices and HOME_NEBULA_WORLD validates cleanly', () => {
  const torus = createTorus(1.0, 0.16, 12, 48);
  assert.ok(torus.indices instanceof Uint16Array);
  assert.equal(torus.indexCount % 3, 0);
  for (let i = 0; i < torus.indexCount; i += 1) {
    assert.ok(torus.indices[i] < torus.vertexCount);
  }
  const result = assertValidWorld(HOME_NEBULA_WORLD);
  assert.equal(result.ok, true);
  assert.equal(result.warnings.length, 0);
});
