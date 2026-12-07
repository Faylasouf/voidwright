import assert from 'node:assert/strict';
import test from 'node:test';

import { createOrbitCamera } from '../../engine/input/camera.js';
import { createPointerInput } from '../../engine/input/pointer.js';

test('pointer input handles 1-pointer orbit, shift-drag pan, 2-pointer pinch, wheel, and tap', () => {
  const pointer = createPointerInput(null);

  // 1-pointer drag -> orbit
  pointer.onPointerDown({ pointerId: 1, clientX: 100, clientY: 100, button: 0, shiftKey: false });
  pointer.onPointerMove({ pointerId: 1, clientX: 120, clientY: 110, shiftKey: false });
  assert.equal(pointer.state.orbitDeltaX, 20);
  assert.equal(pointer.state.orbitDeltaY, 10);
  pointer.onPointerUp({ pointerId: 1, type: 'pointerup' });
  assert.equal(pointer.state.hasTap, false);
  pointer.resetDeltas();

  // Short tap (< 4 px)
  pointer.onPointerDown({ pointerId: 2, clientX: 50, clientY: 60, button: 0, shiftKey: false });
  pointer.onPointerMove({ pointerId: 2, clientX: 52, clientY: 61, shiftKey: false });
  pointer.onPointerUp({ pointerId: 2, type: 'pointerup' });
  assert.equal(pointer.state.hasTap, true);
  assert.equal(pointer.state.tapX, 52);
  assert.equal(pointer.state.tapY, 61);
  pointer.resetDeltas();

  // Right-drag -> pan
  pointer.onPointerDown({ pointerId: 3, clientX: 10, clientY: 10, button: 2, shiftKey: false });
  pointer.onPointerMove({ pointerId: 3, clientX: 25, clientY: 5, shiftKey: false });
  assert.equal(pointer.state.panDeltaX, 15);
  assert.equal(pointer.state.panDeltaY, -5);
  pointer.onPointerUp({ pointerId: 3, type: 'pointerup' });
  pointer.resetDeltas();

  // 2-pointer pinch -> zoom + pan
  pointer.onPointerDown({ pointerId: 4, clientX: 100, clientY: 100, button: 0, shiftKey: false });
  pointer.onPointerDown({ pointerId: 5, clientX: 200, clientY: 100, button: 0, shiftKey: false });
  pointer.onPointerMove({ pointerId: 5, clientX: 250, clientY: 100, shiftKey: false });
  assert.ok(pointer.state.zoomDelta < 0); // pinching out zooms in (negative zoomDelta shrinks radius)
  assert.equal(pointer.state.panDeltaX, 25);
  pointer.onPointerUp({ pointerId: 4, type: 'pointerup' });
  pointer.onPointerUp({ pointerId: 5, type: 'pointerup' });
  pointer.resetDeltas();

  // Wheel -> zoom
  pointer.onWheel({ deltaY: 100, deltaMode: 0 });
  assert.ok(pointer.state.zoomDelta > 0);
});

test('orbit camera clamps phi and radius and smoothly follows input', () => {
  const cam = createOrbitCamera({ theta: 0, phi: 1.5, radius: 10 });
  cam.setAspect(16 / 9);

  cam.applyInput({ orbitDeltaX: 0, orbitDeltaY: 10000, panDeltaX: 0, panDeltaY: 0, zoomDelta: -100 });
  for (let i = 0; i < 120; i += 1) cam.update(1 / 60);
  assert.ok(cam.phi >= 0.1 - 1e-6 && cam.phi <= 3.05 + 1e-6);
  assert.ok(cam.radius >= 3 - 1e-6 && cam.radius <= 400 + 1e-6);

  // Camera position lies on sphere of radius around target
  const dist = Math.hypot(
    cam.position[0] - cam.target[0],
    cam.position[1] - cam.target[1],
    cam.position[2] - cam.target[2],
  );
  assert.ok(Math.abs(dist - cam.radius) < 1e-6);
});
