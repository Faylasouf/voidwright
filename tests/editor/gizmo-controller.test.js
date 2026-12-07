import assert from 'node:assert/strict';
import test from 'node:test';

import { createGizmoController } from '../../engine/editor/gizmo-controller.js';
import { MIN_SCALE_FLOOR } from '../../engine/editor/gizmo-drag.js';
import { createTransformGizmo, pickGizmoAxis, snapValue } from '../../engine/gfx/gizmos.js';
import { createOrbitCamera } from '../../engine/input/camera.js';
import { invert } from '../../engine/math/mat4.js';

/**
 * Projects a camera-relative 3D point through viewProjMatrix into NDC [ndcX, ndcY].
 * @param {Float32Array} vp
 * @param {number} rx
 * @param {number} ry
 * @param {number} rz
 * @returns {[number, number]}
 */
function projectRelToNdc(vp, rx, ry, rz) {
  const cx = vp[0] * rx + vp[4] * ry + vp[8] * rz + vp[12];
  const cy = vp[1] * rx + vp[5] * ry + vp[9] * rz + vp[13];
  const cw = vp[3] * rx + vp[7] * ry + vp[11] * rz + vp[15];
  return [cx / cw, cy / cw];
}

function makeCamera({ theta = 0.65, phi = 1.15, radius = 10, target = [0, 0, 0] } = {}) {
  const cam = createOrbitCamera({ theta, phi, radius, target });
  cam.setAspect(16 / 9);
  const invVP = new Float32Array(16);
  invert(invVP, cam.viewProjMatrix);
  return { cam, invVP };
}

test('hitTestAxis accurately picks X, Y, and Z arrows and returns null on empty space', () => {
  const { cam, invVP } = makeCamera({ theta: 0.7, phi: 1.1, radius: 10 });
  const ctrl = createGizmoController();
  const gizmoSize = 1.5;

  // Entity at world origin -> camera-relative position is -cam.position
  const relOrigin = [-cam.position[0], -cam.position[1], -cam.position[2]];

  const [xNdcX, xNdcY] = projectRelToNdc(cam.viewProjMatrix, relOrigin[0] + 1.0, relOrigin[1], relOrigin[2]);
  const [yNdcX, yNdcY] = projectRelToNdc(cam.viewProjMatrix, relOrigin[0], relOrigin[1] + 1.0, relOrigin[2]);
  const [zNdcX, zNdcY] = projectRelToNdc(cam.viewProjMatrix, relOrigin[0], relOrigin[1], relOrigin[2] + 1.0);

  assert.equal(ctrl.hitTestAxis(xNdcX, xNdcY, invVP, relOrigin, gizmoSize), 'x');
  assert.equal(ctrl.hitTestAxis(yNdcX, yNdcY, invVP, relOrigin, gizmoSize), 'y');
  assert.equal(ctrl.hitTestAxis(zNdcX, zNdcY, invVP, relOrigin, gizmoSize), 'z');
  assert.equal(ctrl.hitTestAxis(0.95, 0.95, invVP, relOrigin, gizmoSize), null);

  // Also supports world-space gizmoPos when cameraPos is supplied
  assert.equal(ctrl.hitTestAxis(xNdcX, xNdcY, invVP, [0, 0, 0], gizmoSize, cam.position), 'x');
  assert.equal(ctrl.hitTestAxis(yNdcX, yNdcY, invVP, [0, 0, 0], gizmoSize, cam.position), 'y');
  assert.equal(ctrl.hitTestAxis(zNdcX, zNdcY, invVP, [0, 0, 0], gizmoSize, cam.position), 'z');
});

test('hover, active axis, and isDragging state transitions work cleanly', () => {
  const { cam, invVP } = makeCamera({ theta: 0, phi: Math.PI / 2, radius: 10 });
  const ctrl = createGizmoController();

  assert.equal(ctrl.isDragging(), false);
  assert.equal(ctrl.getHoverAxis(), null);
  assert.equal(ctrl.getActiveAxis(), null);

  ctrl.setHoverAxis('y');
  assert.equal(ctrl.getHoverAxis(), 'y');
  assert.equal(ctrl.getActiveAxis(), null);

  // Invalid axis should not start dragging
  assert.equal(ctrl.beginDrag({ axis: 'invalid', entityId: 'e1' }), false);
  assert.equal(ctrl.isDragging(), false);

  // Valid drag starts and tracks active axis
  const started = ctrl.beginDrag({
    axis: 'x',
    mode: 'move',
    entityId: 'box_1',
    startPosition: [0, 0, 0],
    startRotation: [0, 0, 0],
    startScale: [1, 1, 1],
    startNdcX: 0,
    startNdcY: 0,
    gizmoWorldPos: [0, 0, 0],
    invViewProj: invVP,
  });
  assert.equal(started, true);
  assert.equal(ctrl.isDragging(), true);
  assert.equal(ctrl.getActiveAxis(), 'x');

  // Ending without any movement reports committed: false and resets state
  const emptyEnd = ctrl.endDrag();
  assert.deepEqual(emptyEnd, { committed: false, entityId: 'box_1', axis: 'x', mode: 'move' });
  assert.equal(ctrl.isDragging(), false);
  assert.equal(ctrl.getActiveAxis(), null);
  assert.equal(ctrl.updateDrag({ ndcX: 0.2, ndcY: 0, invViewProj: invVP, cameraPos: cam.position }), null);
});

test('Move mode translates accurately along world and local axes with and without snapping', () => {
  // Camera at (0, 0, 10) looking directly at (0, 0, 0)
  const { cam, invVP } = makeCamera({ theta: 0, phi: Math.PI / 2, radius: 10 });
  const ctrl = createGizmoController();

  const [startNdcX, startNdcY] = projectRelToNdc(cam.viewProjMatrix, 0, 0, -10);
  const [targetNdcX, targetNdcY] = projectRelToNdc(cam.viewProjMatrix, 2.35, 0, -10);

  // Free move along +X
  assert.equal(ctrl.beginDrag({
    axis: 'x',
    mode: 'move',
    space: 'world',
    entityId: 'ship',
    startPosition: [1, 2, 3],
    startRotation: [0, 0, 0],
    startScale: [1, 1, 1],
    startNdcX,
    startNdcY,
    gizmoWorldPos: [0, 0, 0],
    invViewProj: invVP,
  }), true);

  const freeMove = ctrl.updateDrag({
    ndcX: targetNdcX,
    ndcY: targetNdcY,
    invViewProj: invVP,
    cameraPos: cam.position,
  });
  assert.ok(freeMove !== null);
  assert.ok(Math.abs(freeMove.position[0] - 3.35) < 1e-3, `expected ~3.35, got ${freeMove.position[0]}`);
  assert.equal(freeMove.position[1], 2);
  assert.equal(freeMove.position[2], 3);

  // Snapped move (grid: 0.5) -> 2.35 snaps to 2.5 -> 1 + 2.5 = 3.5
  const snappedMove = ctrl.updateDrag({
    ndcX: targetNdcX,
    ndcY: targetNdcY,
    invViewProj: invVP,
    cameraPos: cam.position,
    snapConfig: { enabled: true, grid: 0.5 },
  });
  assert.ok(snappedMove !== null);
  assert.equal(snappedMove.position[0], 3.5);
  assert.equal(snappedMove.position[1], 2);
  assert.equal(snappedMove.position[2], 3);

  const ended = ctrl.endDrag();
  assert.deepEqual(ended, { committed: true, entityId: 'ship', axis: 'x', mode: 'move' });
  assert.equal(ctrl.isDragging(), false);

  // Local space move: entity rotated 90 deg around Z so local +X points along world +Y
  const [upNdcX, upNdcY] = projectRelToNdc(cam.viewProjMatrix, 0, 2.0, -10);
  assert.equal(ctrl.beginDrag({
    axis: 'x',
    mode: 'move',
    space: 'local',
    entityId: 'rotated_ship',
    startPosition: [0, 0, 0],
    startRotation: [0, 0, Math.PI / 2],
    startScale: [1, 1, 1],
    startNdcX,
    startNdcY,
    gizmoWorldPos: [0, 0, 0],
    invViewProj: invVP,
  }), true);

  const localMove = ctrl.updateDrag({
    ndcX: upNdcX,
    ndcY: upNdcY,
    invViewProj: invVP,
    cameraPos: cam.position,
  });
  assert.ok(localMove !== null);
  assert.ok(Math.abs(localMove.position[0]) < 1e-3);
  assert.ok(Math.abs(localMove.position[1] - 2.0) < 1e-3);
  assert.equal(ctrl.endDrag().committed, true);
});

test('Rotate mode computes rotation deltas with and without angle snapping', () => {
  // Camera on +Z looking at origin -> Z-rotation plane (XY) faces camera directly
  const { cam, invVP } = makeCamera({ theta: 0, phi: Math.PI / 2, radius: 10 });
  const ctrl = createGizmoController();

  // Start at +X on the XY plane (1, 0, -10), drag to ~40 degrees (cos 40°, sin 40°)
  const angleRad = (40 * Math.PI) / 180;
  const [startNdcX, startNdcY] = projectRelToNdc(cam.viewProjMatrix, 1, 0, -10);
  const [endNdcX, endNdcY] = projectRelToNdc(cam.viewProjMatrix, Math.cos(angleRad), Math.sin(angleRad), -10);

  assert.equal(ctrl.beginDrag({
    axis: 'z',
    mode: 'rotate',
    entityId: 'turret',
    startPosition: [0, 0, 0],
    startRotation: [0, 0, 0],
    startScale: [1, 1, 1],
    startNdcX,
    startNdcY,
    gizmoWorldPos: [0, 0, 0],
    invViewProj: invVP,
  }), true);

  const freeRot = ctrl.updateDrag({
    ndcX: endNdcX,
    ndcY: endNdcY,
    invViewProj: invVP,
    cameraPos: cam.position,
  });
  assert.ok(freeRot !== null);
  assert.ok(Math.abs(freeRot.rotation[2] - angleRad) < 1e-3, `expected ~${angleRad}, got ${freeRot.rotation[2]}`);
  assert.equal(freeRot.rotation[0], 0);
  assert.equal(freeRot.rotation[1], 0);

  // Snap to 45° (PI/4): 40° snaps to 45°
  const snapStep = Math.PI / 4;
  const snappedRot = ctrl.updateDrag({
    ndcX: endNdcX,
    ndcY: endNdcY,
    invViewProj: invVP,
    cameraPos: cam.position,
    snapConfig: { enabled: true, angle: snapStep },
  });
  assert.ok(snappedRot !== null);
  assert.ok(Math.abs(snappedRot.rotation[2] - snapStep) < 1e-6);

  assert.deepEqual(ctrl.endDrag(), { committed: true, entityId: 'turret', axis: 'z', mode: 'rotate' });
});

test('Scale mode updates scale with snapping and enforces MIN_SCALE_FLOOR', () => {
  const { cam, invVP } = makeCamera({ theta: 0, phi: Math.PI / 2, radius: 10 });
  const ctrl = createGizmoController();

  const [startNdcX, startNdcY] = projectRelToNdc(cam.viewProjMatrix, 0, 0, -10);
  const [growNdcX, growNdcY] = projectRelToNdc(cam.viewProjMatrix, 0, 1.38, -10);
  const [shrinkNdcX, shrinkNdcY] = projectRelToNdc(cam.viewProjMatrix, 0, -4.0, -10);

  assert.equal(ctrl.beginDrag({
    axis: 'y',
    mode: 'scale',
    entityId: 'pillar',
    startPosition: [0, 0, 0],
    startRotation: [0, 0, 0],
    startScale: [1, 1, 1],
    startNdcX,
    startNdcY,
    gizmoWorldPos: [0, 0, 0],
    invViewProj: invVP,
  }), true);

  const freeScale = ctrl.updateDrag({
    ndcX: growNdcX,
    ndcY: growNdcY,
    invViewProj: invVP,
    cameraPos: cam.position,
  });
  assert.ok(freeScale !== null);
  assert.ok(Math.abs(freeScale.scale[1] - 2.38) < 1e-3);
  assert.equal(freeScale.scale[0], 1);
  assert.equal(freeScale.scale[2], 1);

  // Snapped scale (step 0.25): delta 1.38 -> 1.5 -> scale 2.5
  const snappedScale = ctrl.updateDrag({
    ndcX: growNdcX,
    ndcY: growNdcY,
    invViewProj: invVP,
    cameraPos: cam.position,
    snapConfig: { enabled: true, scale: 0.25 },
  });
  assert.ok(snappedScale !== null);
  assert.equal(snappedScale.scale[1], 2.5);

  // Negative drag clamps at MIN_SCALE_FLOOR
  const clampedScale = ctrl.updateDrag({
    ndcX: shrinkNdcX,
    ndcY: shrinkNdcY,
    invViewProj: invVP,
    cameraPos: cam.position,
  });
  assert.ok(clampedScale !== null);
  assert.equal(clampedScale.scale[1], MIN_SCALE_FLOOR);

  assert.deepEqual(ctrl.endDrag(), { committed: true, entityId: 'pillar', axis: 'y', mode: 'scale' });
});

test('createTransformGizmo supports distance-compensated scale, activeAxis highlighting, and move/rotate/scale modes', () => {
  const buffers = [];
  const vaos = [];
  const uniforms = { scale: null, origin: null };
  const drawCalls = [];

  const mockBackend = {
    createProgram: () => ({ id: 'prog' }),
    getUniformLocation: (_prog, name) => name,
    createBuffer: (_kind, data) => {
      const buf = { id: buffers.length, data };
      buffers.push(buf);
      return buf;
    },
    createVertexArray: (desc) => {
      const vao = { id: vaos.length, buffer: desc.attributes[0].buffer };
      vaos.push(vao);
      return vao;
    },
    setDepthTest: () => {},
    setCullFace: () => {},
    setBlend: () => {},
    useProgram: () => {},
    setUniformMat4: () => {},
    setUniformVec3: (_loc, x, y, z) => { uniforms.origin = [x, y, z]; },
    setUniformFloat: (_loc, val) => { uniforms.scale = val; },
    bindVertexArray: (vao) => { drawCalls.push({ vao }); },
    drawArrays: (mode, count) => { drawCalls[drawCalls.length - 1].mode = mode; drawCalls[drawCalls.length - 1].count = count; },
  };

  const gizmo = createTransformGizmo(mockBackend);
  const vp = new Float32Array(16);

  // Backward-compatible 4-arg call: near distance clamps to 0.8
  gizmo.draw(vp, 0, 0, -2);
  assert.equal(uniforms.scale, 0.8);
  assert.equal(drawCalls[0].count, 18);

  // Far distance scales proportionally: dist = 20 -> 20 * 0.16 = 3.2
  gizmo.draw(vp, 0, 0, -20, { activeAxis: 'x', mode: 'move' });
  assert.ok(Math.abs(uniforms.scale - 3.2) < 1e-6);
  assert.notEqual(drawCalls[1].vao.id, drawCalls[0].vao.id);
  // Highlighted X axis uses bright yellow-white color (r = 1.0, g >= 0.9) on first vertex
  const xHighlightVerts = drawCalls[1].vao.buffer.data;
  assert.equal(xHighlightVerts[3], 1.0);
  assert.ok(xHighlightVerts[4] >= 0.9);

  // Rotate and scale modes bind distinct geometry
  gizmo.draw(vp, 0, 0, -10, { activeAxis: 'y', mode: 'rotate' });
  assert.equal(drawCalls[2].count, 144);
  gizmo.draw(vp, 0, 0, -10, { activeAxis: 'z', mode: 'scale' });
  assert.equal(drawCalls[3].count, 30);

  // Verify existing exports remain intact
  assert.equal(snapValue(2.6, 0.5), 2.5);
  const len = Math.hypot(0.6, 0, -10);
  assert.equal(pickGizmoAxis(0, 0, -10, 0.6 / len, 0, -10 / len, 1.5), 'x');
});
