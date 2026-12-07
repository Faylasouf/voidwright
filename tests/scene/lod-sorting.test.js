import assert from 'node:assert/strict';
import test from 'node:test';

import { createPrng } from '../../engine/core/prng.js';
import { now } from '../../engine/core/timing.js';
import { createOrbitCamera } from '../../engine/input/camera.js';
import { fromViewProj } from '../../engine/math/frustum.js';
import { buildRenderQueue } from '../../engine/scene/culling.js';
import { buildScene } from '../../engine/scene/scene.js';

test('M6.2: 2,000-entity stress world culls, assigns LOD, skips sub-pixel entities, and sorts in-place within budget', () => {
  const prng = createPrng(12345);
  const entities = [];
  for (let i = 0; i < 2000; i += 1) {
    entities.push({
      id: `e${i}`,
      prim: i % 3 === 0 ? 'sphere' : 'box',
      detail: 1,
      material: i % 2 === 0 ? 'm0' : 'm1',
      position: [prng.range(-120, 120), prng.range(-40, 40), prng.range(-120, 120)],
      scale: i === 0 ? 0.001 : prng.range(0.5, 2.0),
    });
  }
  // Place entity 0 far away and tiny so it must be skipped as sub-pixel (< 1 px)
  entities[0].position = [0, 0, -500];

  const world = {
    format: 'voidwright-world',
    version: '1.0',
    sky: { seed: 1, baseColor: '#05020f' },
    stars: { seed: 1, count: 100, minRadius: 500, maxRadius: 900, palette: ['#ffffff'], size: 1 },
    materials: [
      { id: 'm0', kind: 'lit', color: '#8866ff' },
      { id: 'm1', kind: 'emissive', color: '#ffd08a' },
    ],
    meshes: [],
    entities,
  };

  const scene = buildScene(world);
  const cam = createOrbitCamera({ radius: 30, theta: 0, phi: Math.PI / 2, far: 1500 });
  cam.setAspect(16 / 9);
  const frustum = new Float32Array(24);
  fromViewProj(frustum, cam.viewProjMatrix);

  const queue = {
    ids: new Int32Array(scene.count),
    lods: new Uint8Array(scene.count),
    keys: new Uint32Array(scene.count),
  };

  const t0 = now();
  const visibleCount = buildRenderQueue(
    scene,
    frustum,
    cam.position[0],
    cam.position[1],
    cam.position[2],
    1080,
    Math.PI / 3,
    queue,
  );
  const elapsedMs = now() - t0;

  assert.ok(visibleCount > 0 && visibleCount < 2000);
  // Keys must be non-decreasing
  for (let i = 1; i < visibleCount; i += 1) {
    assert.ok(queue.keys[i - 1] <= queue.keys[i]);
    assert.ok(queue.lods[i] >= 1 && queue.lods[i] <= 4);
  }
  // Sub-pixel entity 0 should not be in the queue
  for (let i = 0; i < visibleCount; i += 1) {
    assert.notEqual(queue.ids[i], 0);
  }
  assert.ok(elapsedMs < 20, `2,000-entity queue took ${elapsedMs.toFixed(2)} ms`);
});
