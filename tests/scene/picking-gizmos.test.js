import assert from 'node:assert/strict';
import test from 'node:test';

import { pickGizmoAxis, snapValue } from '../../engine/gfx/gizmos.js';
import { createOrbitCamera } from '../../engine/input/camera.js';
import { invert } from '../../engine/math/mat4.js';
import { pickEntity } from '../../engine/scene/picking.js';
import { buildScene } from '../../engine/scene/scene.js';

test('M7.1: CPU ray-sphere picking selects the closest entity at screen center without GPU readback', () => {
  const scene = buildScene({
    format: 'voidwright-world',
    version: '1.0',
    sky: { seed: 1, baseColor: '#05020f' },
    stars: { seed: 1, count: 10, minRadius: 10, maxRadius: 20, palette: ['#ffffff'], size: 1 },
    materials: [{ id: 'm', kind: 'lit', color: '#ffffff' }],
    meshes: [],
    entities: [
      { id: 'near', prim: 'sphere', material: 'm', position: [0, 0, 2], scale: 1 },
      { id: 'far', prim: 'sphere', material: 'm', position: [0, 0, -4], scale: 1 },
    ],
  });

  const cam = createOrbitCamera({ radius: 10, theta: 0, phi: Math.PI / 2 });
  cam.setAspect(16 / 9);
  const invVP = new Float32Array(16);
  invert(invVP, cam.viewProjMatrix);

  const hit = pickEntity(scene, invVP, cam.position, 0, 0);
  assert.ok(hit !== null);
  assert.equal(hit.entityId, 'near');

  const miss = pickEntity(scene, invVP, cam.position, 0.95, 0.95);
  assert.equal(miss, null);
});

test('M7.2: gizmo axis picking and grid snapping work accurately', () => {
  assert.equal(snapValue(1.37, 0.5), 1.5);
  assert.equal(snapValue(-2.2, 1.0), -2);
  assert.equal(snapValue(1.37, 0), 1.37);

  // Camera at origin looking toward entity at (0, 0, -10); ray aimed at +X handle (0.6, 0, -10)
  const dirLen = Math.hypot(0.6, 0, -10);
  const axis = pickGizmoAxis(0, 0, -10, 0.6 / dirLen, 0, -10 / dirLen, 1.5);
  assert.equal(axis, 'x');
});
