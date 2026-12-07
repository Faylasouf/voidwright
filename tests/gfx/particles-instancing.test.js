import assert from 'node:assert/strict';
import test from 'node:test';

import { createInstanceBatch } from '../../engine/gfx/instancing.js';
import { createParticlePool } from '../../engine/gfx/particles.js';
import { createBloomPost } from '../../engine/gfx/post.js';

test('particle pool emits deterministically, clamps capacity, and expires particles cleanly', () => {
  const a = createParticlePool(16, 999);
  const b = createParticlePool(16, 999);

  assert.equal(a.emitBurst(1, 2, 3, 20, { minLife: 0.2, maxLife: 0.4 }), 16);
  assert.equal(b.emitBurst(1, 2, 3, 20, { minLife: 0.2, maxLife: 0.4 }), 16);
  assert.deepEqual(a.vertexBuffer, b.vertexBuffer);

  a.stepParticles(0.1);
  assert.equal(a.activeCount, 16);
  a.stepParticles(0.5);
  assert.equal(a.activeCount, 0);
});

test('bloom post controller skips cleanly on low/medium tiers and runs 4 passes on high tier', () => {
  const passes = [];
  const lowPost = createBloomPost({ tier: 'low', runBloomPass: (p) => passes.push(p) });
  assert.equal(lowPost.isEnabled(), false);
  assert.equal(lowPost.getPassCount(), 0);
  assert.equal(lowPost.execute(), 0);
  assert.equal(passes.length, 0);

  lowPost.setEnabled(true);
  assert.equal(lowPost.getPassCount(), 4);
  assert.equal(lowPost.execute(), 4);
  assert.deepEqual(passes, ['bright', 'blurH', 'blurV', 'composite']);
});

test('instance batch packs matrices and RGBA colours with capacity clamping', () => {
  const batch = createInstanceBatch(2);
  const m = new Float32Array(16);
  m[0] = 1; m[5] = 1; m[10] = 1; m[15] = 1; m[12] = 7;

  assert.equal(batch.push(m, 0.2, 0.4, 0.8, 1), true);
  assert.equal(batch.push(m, 1, 0.5, 0.25, 0.9), true);
  assert.equal(batch.push(m, 0, 0, 0, 1), false);
  assert.equal(batch.count, 2);
  assert.equal(batch.matrices[12], 7);
  assert.ok(Math.abs(batch.colors[7] - 0.9) < 1e-6);

  batch.reset();
  assert.equal(batch.count, 0);
});
