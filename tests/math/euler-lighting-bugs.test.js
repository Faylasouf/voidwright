import assert from 'node:assert/strict';
import test from 'node:test';

import { eulerDegToQuat, normalizeAngleDeg, quatToEulerDeg } from '../../engine/math/euler.js';
import { rotateVec3 } from '../../engine/math/quat.js';
import { createShadowController } from '../../engine/gfx/shadows.js';
import { addLightEntity, updateEntityLight } from '../../engine/editor/lighting-controls.js';
import { HOME_NEBULA_WORLD } from '../../engine/world/starter-world.js';

function assertAllFinite(arr, label) {
  for (let i = 0; i < arr.length; i += 1) {
    assert.ok(Number.isFinite(arr[i]), `${label}[${i}] must be finite (got ${arr[i]})`);
  }
}

function assertUnitQuat(q, label) {
  assertAllFinite(q, label);
  const len = Math.hypot(q[0], q[1], q[2], q[3]);
  assert.ok(Math.abs(len - 1) < 1e-5, `${label} must be unit length (got ${len})`);
}

function assertSameRotation(q1, q2, label, eps = 1e-4) {
  // Two unit quaternions represent the same 3D rotation iff |dot(q1, q2)| ~= 1
  const dot = Math.abs(q1[0] * q2[0] + q1[1] * q2[1] + q1[2] * q2[2] + q1[3] * q2[3]);
  assert.ok(Math.abs(dot - 1) < eps, `${label}: quaternion mismatch (|dot|=${dot})`);

  // Also verify identical action on basis vectors
  const basis = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const v1 = new Float32Array(3);
  const v2 = new Float32Array(3);
  for (const b of basis) {
    rotateVec3(v1, q1, b);
    rotateVec3(v2, q2, b);
    for (let i = 0; i < 3; i += 1) {
      assert.ok(
        Math.abs(v1[i] - v2[i]) < eps,
        `${label}: rotated basis mismatch on [${b}] axis ${i}: ${v1[i]} vs ${v2[i]}`,
      );
    }
  }
}

function createMockWebGL2Backend() {
  let nextId = 1;
  const gl = {
    TEXTURE_2D: 0x0de1,
    TEXTURE0: 0x84c0,
    DEPTH_COMPONENT24: 0x81a6,
    DEPTH_COMPONENT: 0x1902,
    UNSIGNED_INT: 0x1405,
    TEXTURE_MIN_FILTER: 0x2801,
    TEXTURE_MAG_FILTER: 0x2800,
    TEXTURE_WRAP_S: 0x2802,
    TEXTURE_WRAP_T: 0x2803,
    NEAREST: 0x2600,
    CLAMP_TO_EDGE: 0x812f,
    FRAMEBUFFER: 0x8d40,
    DEPTH_ATTACHMENT: 0x8d00,
    NONE: 0,
    DEPTH_TEST: 0x0b71,
    DEPTH_BUFFER_BIT: 0x0100,
    isContextLost: () => false,
    createTexture: () => ({ id: nextId++ }),
    bindTexture: () => {},
    texImage2D: () => {},
    texParameteri: () => {},
    deleteTexture: () => {},
    createFramebuffer: () => ({ id: nextId++ }),
    bindFramebuffer: () => {},
    framebufferTexture2D: () => {},
    drawBuffers: () => {},
    readBuffer: () => {},
    deleteFramebuffer: () => {},
    viewport: () => {},
    enable: () => {},
    depthMask: () => {},
    clear: () => {},
    activeTexture: () => {},
  };

  return {
    gl,
    createProgram: () => ({ id: nextId++ }),
    getUniformLocation: (_p, name) => ({ name }),
    useProgram: () => {},
    setUniformMat4: () => {},
    restoreViewport: () => {},
    deleteProgram: () => {},
  };
}

function makeBaseWorld() {
  const world = structuredClone(HOME_NEBULA_WORLD);
  world.materials = [
    { id: 'mat-lit', kind: 'lit', color: '#8899aa', roughness: 0.5 },
  ];
  world.entities = [
    {
      id: 'cube-1',
      name: 'Cube',
      prim: 'box',
      material: 'mat-lit',
      position: [0, 0, 0],
    },
  ];
  return world;
}

test('normalizeAngleDeg wraps cleanly into (-180, 180] and guards non-finite values', () => {
  assert.equal(normalizeAngleDeg(0), 0);
  assert.equal(normalizeAngleDeg(-0), 0);
  assert.equal(normalizeAngleDeg(180), 180);
  assert.equal(normalizeAngleDeg(-180), 180);
  assert.equal(normalizeAngleDeg(360), 0);
  assert.equal(normalizeAngleDeg(-360), 0);
  assert.equal(normalizeAngleDeg(270), -90);
  assert.equal(normalizeAngleDeg(-270), 90);
  assert.equal(normalizeAngleDeg(540), 180);
  assert.equal(normalizeAngleDeg(-540), 180);
  assert.equal(normalizeAngleDeg(181), -179);
  assert.equal(normalizeAngleDeg(-181), 179);
  assert.equal(normalizeAngleDeg(Number.NaN), 0);
  assert.equal(normalizeAngleDeg(Number.POSITIVE_INFINITY), 0);
});

test('eulerDegToQuat <-> quatToEulerDeg round-trips across 0, 45, 90, -90, 180 and combined XYZ with zero NaNs', () => {
  const cases = [
    [0, 0, 0],
    [45, 0, 0],
    [0, 45, 0],
    [0, 0, 45],
    [90, 0, 0],
    [0, 90, 0],
    [0, 0, 90],
    [-90, 0, 0],
    [0, -90, 0],
    [0, 0, -90],
    [180, 0, 0],
    [0, 180, 0],
    [0, 0, 180],
    [30, 45, 60],
    [-35, 20, -120],
    [135, -45, 90],
    // Gimbal lock combinations at ±90° pitch
    [30, 90, 0],
    [0, 90, 45],
    [35, 90, -25],
    [30, -90, 0],
    [0, -90, 45],
    [-40, -90, 75],
    [180, 90, 0],
    [180, -90, 0],
  ];

  for (const [rx, ry, rz] of cases) {
    const label = `euler(${rx}, ${ry}, ${rz})`;
    const q1 = eulerDegToQuat(rx, ry, rz);
    assertUnitQuat(q1, `${label} q1`);

    const eulerBack = quatToEulerDeg(q1);
    assertAllFinite(eulerBack, `${label} eulerBack`);
    for (let i = 0; i < 3; i += 1) {
      assert.ok(eulerBack[i] > -180 && eulerBack[i] <= 180, `${label} angle[${i}] out of (-180, 180]: ${eulerBack[i]}`);
    }

    const q2 = eulerDegToQuat(eulerBack[0], eulerBack[1], eulerBack[2]);
    assertUnitQuat(q2, `${label} q2`);
    assertSameRotation(q1, q2, label);

    // For non-gimbal, non-180° single-axis & moderate combined rotations, angles match directly
    if (Math.abs(ry) < 89 && Math.abs(rx) < 180 && Math.abs(rz) < 180) {
      assert.ok(Math.abs(eulerBack[0] - rx) < 1e-3, `${label}: degX ${eulerBack[0]} vs ${rx}`);
      assert.ok(Math.abs(eulerBack[1] - ry) < 1e-3, `${label}: degY ${eulerBack[1]} vs ${ry}`);
      assert.ok(Math.abs(eulerBack[2] - rz) < 1e-3, `${label}: degZ ${eulerBack[2]} vs ${rz}`);
    }
  }

  // Degenerate / unnormalized / non-finite quaternion inputs produce zero NaNs
  assert.deepEqual(quatToEulerDeg([0, 0, 0, 0]), [0, 0, 0]);
  assert.deepEqual(quatToEulerDeg(null), [0, 0, 0]);
  assertAllFinite(quatToEulerDeg([Number.NaN, 0, 0, 1]), 'NaN quat');
  assertUnitQuat(eulerDegToQuat(Number.NaN, Number.POSITIVE_INFINITY, 45), 'non-finite euler');
});

test('createShadowController(null).isReady() returns false without throwing and true when GPU targets allocated', () => {
  const headless = createShadowController(null);
  assert.equal(typeof headless.isReady, 'function');
  assert.equal(headless.isReady(), false);
  headless.setQuality('high');
  assert.equal(headless.isReady(), false);
  headless.dispose();
  assert.equal(headless.isReady(), false);

  // Mock WebGL2 backend
  const mockBackend = createMockWebGL2Backend();
  const ctrl = createShadowController(mockBackend, { quality: 'medium', enabled: true });
  assert.equal(ctrl.isReady(), true);

  ctrl.configure({ enabled: false });
  assert.equal(ctrl.isReady(), false);

  ctrl.configure({ enabled: true, quality: 'high' });
  assert.equal(ctrl.isReady(), true);

  ctrl.setQuality('off');
  assert.equal(ctrl.isReady(), false);

  ctrl.setQuality('low');
  assert.equal(ctrl.isReady(), true);

  ctrl.dispose();
  assert.equal(ctrl.isReady(), false);

  // Backend depth API (non-gl)
  const depthApiBackend = {
    createDepthTexture: (w, h) => ({ w, h }),
    createFramebuffer: () => ({ fb: true }),
    deleteTexture: () => {},
    deleteFramebuffer: () => {},
  };
  const depthCtrl = createShadowController(depthApiBackend, { quality: 'medium' });
  assert.equal(depthCtrl.isReady(), true);
  depthCtrl.dispose();
  assert.equal(depthCtrl.isReady(), false);
});

test('updateEntityLight preserves custom intensities (0.25, 3.7, 10.0) across consecutive updates and defaults range to 60', () => {
  const base = makeBaseWorld();

  // Default point and spot lights use generous range: 60
  const addedPoint = addLightEntity(base, 'point');
  assert.equal(addedPoint.ok, true);
  const pointEnt = addedPoint.worldSpec.entities.find((e) => e.id === addedPoint.entityId);
  assert.equal(pointEnt.light.range, 60);

  const addedSpot = addLightEntity(addedPoint.worldSpec, 'spot');
  assert.equal(addedSpot.ok, true);
  const spotEnt = addedSpot.worldSpec.entities.find((e) => e.id === addedSpot.entityId);
  assert.equal(spotEnt.light.range, 60);

  // Adding a light via updateEntityLight on an existing entity also gets default range: 60
  const attached = updateEntityLight(addedSpot.worldSpec, 'cube-1', { type: 'point', intensity: 4.2 });
  assert.equal(attached.ok, true);
  const attachedEnt = attached.worldSpec.entities.find((e) => e.id === 'cube-1');
  assert.equal(attachedEnt.light.intensity, 4.2);
  assert.equal(attachedEnt.light.range, 60);

  // Consecutive updates must preserve custom intensities and untouched fields without snapping back to 1.5
  let world = attached.worldSpec;
  const id = addedPoint.entityId;

  const step1 = updateEntityLight(world, id, { intensity: 0.25 });
  assert.equal(step1.ok, true);
  assert.equal(step1.worldSpec.entities.find((e) => e.id === id).light.intensity, 0.25);
  assert.equal(step1.worldSpec.entities.find((e) => e.id === id).light.range, 60);
  world = step1.worldSpec;

  // Patching color alone must NOT reset intensity back to 1.5
  const step2 = updateEntityLight(world, id, { color: '#ffaa44' });
  assert.equal(step2.ok, true);
  const ent2 = step2.worldSpec.entities.find((e) => e.id === id);
  assert.equal(ent2.light.intensity, 0.25);
  assert.equal(ent2.light.color, '#ffaa44');
  assert.equal(ent2.light.range, 60);
  world = step2.worldSpec;

  const step3 = updateEntityLight(world, id, { intensity: 3.7 });
  assert.equal(step3.ok, true);
  const ent3 = step3.worldSpec.entities.find((e) => e.id === id);
  assert.equal(ent3.light.intensity, 3.7);
  assert.equal(ent3.light.color, '#ffaa44');
  assert.equal(ent3.light.range, 60);
  world = step3.worldSpec;

  const step4 = updateEntityLight(world, id, { intensity: 10.0 });
  assert.equal(step4.ok, true);
  const ent4 = step4.worldSpec.entities.find((e) => e.id === id);
  assert.equal(ent4.light.intensity, 10.0);
  assert.equal(ent4.light.color, '#ffaa44');
  assert.equal(ent4.light.range, 60);
  world = step4.worldSpec;

  // Zero and upper-bound (20) intensities are valid and preserved across subsequent patches
  const stepZero = updateEntityLight(world, id, { intensity: 0 });
  assert.equal(stepZero.ok, true);
  const stepZeroKeep = updateEntityLight(stepZero.worldSpec, id, { range: 85 });
  assert.equal(stepZeroKeep.ok, true);
  assert.equal(stepZeroKeep.worldSpec.entities.find((e) => e.id === id).light.intensity, 0);
  assert.equal(stepZeroKeep.worldSpec.entities.find((e) => e.id === id).light.range, 85);

  const stepMax = updateEntityLight(stepZeroKeep.worldSpec, id, { intensity: 20 });
  assert.equal(stepMax.ok, true);
  assert.equal(stepMax.worldSpec.entities.find((e) => e.id === id).light.intensity, 20);

  // Spot light preserves direction, spotAngle, range, color when updating only intensity
  const spotId = addedSpot.entityId;
  const spotPatched = updateEntityLight(stepMax.worldSpec, spotId, { intensity: 6.4 });
  assert.equal(spotPatched.ok, true);
  const spotAfter = spotPatched.worldSpec.entities.find((e) => e.id === spotId);
  assert.equal(spotAfter.light.intensity, 6.4);
  assert.equal(spotAfter.light.color, '#e6f2ff');
  assert.equal(spotAfter.light.range, 60);
  assert.equal(spotAfter.light.spotAngle, 35);
  assert.deepEqual(spotAfter.light.direction, [0, -1, -0.4]);

  // Out-of-range or non-finite intensities are rejected
  assert.equal(updateEntityLight(world, id, { intensity: -0.1 }).ok, false);
  assert.equal(updateEntityLight(world, id, { intensity: 20.1 }).ok, false);
  assert.equal(updateEntityLight(world, id, { intensity: Number.NaN }).ok, false);
});
