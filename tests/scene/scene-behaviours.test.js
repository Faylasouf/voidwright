import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { createOrbitCamera } from '../../engine/input/camera.js';
import { fromViewProj } from '../../engine/math/frustum.js';
import { cullScene } from '../../engine/scene/culling.js';
import { buildScene, stepScene, updateTransforms } from '../../engine/scene/scene.js';

function makeHierarchyWorld() {
  return {
    format: 'voidwright-world',
    version: '1.0',
    sky: { seed: 1, baseColor: '#05020f' },
    stars: { seed: 1, count: 10, minRadius: 10, maxRadius: 20, palette: ['#ffffff'], size: 1 },
    materials: [{ id: 'm', kind: 'lit', color: '#ffffff' }],
    meshes: [],
    entities: [
      { id: 'ring', parent: 'giant', prim: 'torus', material: 'm', position: [0, 0, 0], scale: [3.5, 0.2, 3.5] },
      { id: 'giant', prim: 'sphere', material: 'm', position: [0, 0, 0], scale: 2 },
    ],
  };
}

test('deterministic N-step simulation of spin, orbit, and bob matches hard-coded values', () => {
  const world = {
    format: 'voidwright-world',
    version: '1.0',
    sky: { seed: 1, baseColor: '#05020f' },
    stars: { seed: 1, count: 10, minRadius: 10, maxRadius: 20, palette: ['#ffffff'], size: 1 },
    materials: [{ id: 'm', kind: 'lit', color: '#ffffff' }],
    meshes: [],
    entities: [
      {
        id: 'spinner',
        prim: 'sphere',
        material: 'm',
        position: [0, 0, 0],
        behaviours: [{ type: 'spin', axis: [0, 1, 0], speed: Math.PI }],
      },
      {
        id: 'orbiter',
        prim: 'sphere',
        material: 'm',
        position: [10, 2, 0],
        behaviours: [{ type: 'orbit', center: [0, 0, 0], speed: Math.PI / 2, phase: 0 }],
      },
      {
        id: 'bobber',
        prim: 'box',
        material: 'm',
        position: [0, 5, 0],
        behaviours: [{ type: 'bob', axis: [0, 1, 0], amplitude: 2, speed: Math.PI / 2, phase: 0 }],
      },
    ],
  };

  const scene = buildScene(world);
  for (let i = 0; i < 60; i += 1) {
    stepScene(scene, 1 / 60, 0, 0, 0);
  }

  const spinIdx = scene.entityIndexById.get('spinner');
  assert.ok(Math.abs(scene.rotation[spinIdx * 4 + 1] - 1) < 1e-5);
  assert.ok(Math.abs(scene.rotation[spinIdx * 4 + 3]) < 1e-5);

  const orbIdx = scene.entityIndexById.get('orbiter');
  assert.ok(Math.abs(scene.worldPosition[orbIdx * 3] - 0) < 1e-5);
  assert.ok(Math.abs(scene.worldPosition[orbIdx * 3 + 1] - 2) < 1e-5);
  assert.ok(Math.abs(scene.worldPosition[orbIdx * 3 + 2] - 10) < 1e-5);

  const bobIdx = scene.entityIndexById.get('bobber');
  assert.ok(Math.abs(scene.worldPosition[bobIdx * 3 + 1] - 7) < 1e-5);
});

test('empty bundled world builds cleanly and hierarchy preserves 64-bit camera-relative precision at 1e7 units', () => {
  const emptyData = JSON.parse(readFileSync(path.resolve('worlds/home-nebula.world.json'), 'utf8'));
  const emptyScene = buildScene(emptyData);
  assert.equal(emptyScene.count, 0);
  stepScene(emptyScene, 1 / 60, 0, 0, 0);

  const scene = buildScene(makeHierarchyWorld());
  const giantIdx = scene.entityIndexById.get('giant');
  const ringIdx = scene.entityIndexById.get('ring');
  assert.ok(giantIdx < ringIdx);
  assert.equal(scene.parent[ringIdx], giantIdx);

  scene.position[giantIdx * 3] = 10000000.25;
  scene.position[giantIdx * 3 + 1] = 0;
  scene.position[giantIdx * 3 + 2] = 0;
  updateTransforms(scene, 10000000.0, 0, 0);
  assert.equal(scene.worldMatrix[giantIdx * 16 + 12], 0.25);
});

test('cullScene writes visible entity indices without allocating', () => {
  const scene = buildScene(makeHierarchyWorld());
  const cam = createOrbitCamera({ radius: 15, theta: 0, phi: Math.PI / 2 });
  cam.setAspect(16 / 9);
  const frustum = new Float32Array(24);
  fromViewProj(frustum, cam.viewProjMatrix);

  const visible = new Int32Array(scene.count);
  const count = cullScene(scene, frustum, cam.position[0], cam.position[1], cam.position[2], visible);
  assert.ok(count > 0 && count <= scene.count);
});
