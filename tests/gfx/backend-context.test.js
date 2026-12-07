import assert from 'node:assert/strict';
import test from 'node:test';
import { createBackend } from '../../engine/gfx/backend-gl2.js';

function createMockCanvas(gl) {
  const listeners = new Map();
  return {
    getContext(type) {
      assert.equal(type, 'webgl2');
      return gl;
    },
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(listener);
    },
    dispatch(type, event) {
      for (const listener of listeners.get(type) || []) listener(event);
    },
  };
}

function createMockGl({ loseContextAvailable = true } = {}) {
  let lost = false;
  let extensionRequested = false;
  let loseCalls = 0;
  let clearCalls = 0;
  let clearColor = null;
  let viewport = null;
  const extension = loseContextAvailable ? {
    loseContext() {
      loseCalls += 1;
      lost = true;
    },
  } : null;

  return {
    COLOR_BUFFER_BIT: 1,
    DEPTH_BUFFER_BIT: 4,
    isContextLost() { return lost; },
    getExtension(name) {
      assert.equal(name, 'WEBGL_lose_context');
      extensionRequested = true;
      return extension;
    },
    clear() { clearCalls += 1; },
    clearColor(red, green, blue, alpha) { clearColor = [red, green, blue, alpha]; },
    viewport(x, y, width, height) { viewport = [x, y, width, height]; },
    setLost(value) { lost = value; },
    snapshot() { return { extensionRequested, loseCalls, clearCalls, clearColor, viewport, lost }; },
  };
}

test('context loss prevents default and pauses, then restoration rebuilds state', () => {
  const gl = createMockGl();
  const canvas = createMockCanvas(gl);
  let lostCalls = 0;
  let restoredCalls = 0;
  const backend = createBackend(canvas, {
    onContextLost() { lostCalls += 1; },
    onContextRestored() { restoredCalls += 1; },
  });

  backend.setClearColor(0.1, 0.2, 0.3);
  backend.resize(640, 360);
  let prevented = false;
  gl.setLost(true);
  canvas.dispatch('webglcontextlost', { preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(lostCalls, 1);
  backend.clear();
  assert.equal(gl.snapshot().clearCalls, 0);

  gl.setLost(false);
  canvas.dispatch('webglcontextrestored', {});
  assert.equal(restoredCalls, 1);
  assert.deepEqual(gl.snapshot().clearColor, [0.1, 0.2, 0.3, 1]);
  assert.deepEqual(gl.snapshot().viewport, [0, 0, 640, 360]);
  backend.clear();
  assert.equal(gl.snapshot().clearCalls, 1);
});

test('forceContextLoss uses the lose-context extension and degrades cleanly', () => {
  const gl = createMockGl();
  const canvas = createMockCanvas(gl);
  const backend = createBackend(canvas);
  assert.equal(backend.forceContextLoss(), true);
  assert.equal(backend.isContextLost(), true);
  assert.equal(gl.snapshot().loseCalls, 1);
  assert.equal(gl.snapshot().extensionRequested, true);
  assert.equal(backend.forceContextLoss(), false);
});

test('missing lose-context extension returns false instead of throwing', () => {
  const gl = createMockGl({ loseContextAvailable: false });
  const canvas = createMockCanvas(gl);
  const backend = createBackend(canvas);
  assert.equal(backend.forceContextLoss(), false);
  assert.equal(backend.isContextLost(), false);
});

test('missing WebGL2 returns null', () => {
  const canvas = createMockCanvas(null);
  assert.equal(createBackend(canvas), null);
});
