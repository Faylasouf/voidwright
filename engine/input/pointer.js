const MAX_POINTERS = 5;
const TAP_MAX_DIST_SQ = 16; // 4 px squared

/**
 * Normalised pointer, touch and wheel input handler with zero per-event allocation.
 * Tracks up to 5 active pointers in preallocated typed arrays.
 *
 * Gestures:
 * - 1 pointer drag: orbit
 * - Right-button or Shift+drag: pan
 * - 2 pointers: pinch zoom + pan
 * - Wheel: zoom
 * - Movement under 4 px: tap
 *
 * @param {HTMLElement | null} target Element to listen on (typically the canvas).
 */
export function createPointerInput(target) {
  const ids = new Int32Array(MAX_POINTERS);
  const posX = new Float32Array(MAX_POINTERS);
  const posY = new Float32Array(MAX_POINTERS);
  const startX = new Float32Array(MAX_POINTERS);
  const startY = new Float32Array(MAX_POINTERS);
  const buttons = new Uint8Array(MAX_POINTERS);
  const shiftFlags = new Uint8Array(MAX_POINTERS);
  const movedFlags = new Uint8Array(MAX_POINTERS);
  let activeCount = 0;

  let prevPinchDist = 0;
  let prevMidX = 0;
  let prevMidY = 0;

  const state = {
    orbitDeltaX: 0,
    orbitDeltaY: 0,
    panDeltaX: 0,
    panDeltaY: 0,
    zoomDelta: 0,
    hasTap: false,
    tapX: 0,
    tapY: 0,
    activePointers: 0,
  };

  function findSlot(pointerId) {
    for (let i = 0; i < activeCount; i += 1) {
      if (ids[i] === pointerId) return i;
    }
    return -1;
  }

  function updatePinchBaseline() {
    if (activeCount < 2) {
      prevPinchDist = 0;
      return;
    }
    const dx = posX[1] - posX[0];
    const dy = posY[1] - posY[0];
    prevPinchDist = Math.hypot(dx, dy);
    prevMidX = (posX[0] + posX[1]) * 0.5;
    prevMidY = (posY[0] + posY[1]) * 0.5;
  }

  /** @param {PointerEvent} event */
  function onPointerDown(event) {
    const existing = findSlot(event.pointerId);
    if (existing >= 0) return;
    if (activeCount >= MAX_POINTERS) return;

    const slot = activeCount;
    ids[slot] = event.pointerId;
    posX[slot] = event.clientX;
    posY[slot] = event.clientY;
    startX[slot] = event.clientX;
    startY[slot] = event.clientY;
    buttons[slot] = event.button | 0;
    shiftFlags[slot] = event.shiftKey ? 1 : 0;
    movedFlags[slot] = 0;
    activeCount += 1;
    state.activePointers = activeCount;

    if (activeCount === 2) updatePinchBaseline();
    if (target && typeof target.setPointerCapture === 'function') {
      try { target.setPointerCapture(event.pointerId); } catch { /* ignore synthetic events */ }
    }
  }

  /** @param {PointerEvent} event */
  function onPointerMove(event) {
    const slot = findSlot(event.pointerId);
    if (slot < 0) return;

    const nextX = event.clientX;
    const nextY = event.clientY;
    const dx = nextX - posX[slot];
    const dy = nextY - posY[slot];
    posX[slot] = nextX;
    posY[slot] = nextY;

    const totalDx = nextX - startX[slot];
    const totalDy = nextY - startY[slot];
    if (totalDx * totalDx + totalDy * totalDy >= TAP_MAX_DIST_SQ) {
      movedFlags[slot] = 1;
    }

    if (activeCount === 1) {
      const isPan = buttons[0] === 2 || shiftFlags[0] === 1 || Boolean(event.shiftKey);
      if (isPan) {
        state.panDeltaX += dx;
        state.panDeltaY += dy;
      } else {
        state.orbitDeltaX += dx;
        state.orbitDeltaY += dy;
      }
    } else if (activeCount >= 2 && (slot === 0 || slot === 1)) {
      const pdx = posX[1] - posX[0];
      const pdy = posY[1] - posY[0];
      const dist = Math.hypot(pdx, pdy);
      const midX = (posX[0] + posX[1]) * 0.5;
      const midY = (posY[0] + posY[1]) * 0.5;
      if (prevPinchDist > 0) {
        state.zoomDelta += (prevPinchDist - dist) * 0.01;
        state.panDeltaX += midX - prevMidX;
        state.panDeltaY += midY - prevMidY;
      }
      prevPinchDist = dist;
      prevMidX = midX;
      prevMidY = midY;
    }
  }

  /** @param {PointerEvent} event */
  function onPointerUp(event) {
    const slot = findSlot(event.pointerId);
    if (slot < 0) return;

    if (activeCount === 1 && movedFlags[slot] === 0 && event.type === 'pointerup') {
      state.hasTap = true;
      state.tapX = posX[slot];
      state.tapY = posY[slot];
    }

    const last = activeCount - 1;
    if (slot !== last) {
      ids[slot] = ids[last];
      posX[slot] = posX[last];
      posY[slot] = posY[last];
      startX[slot] = startX[last];
      startY[slot] = startY[last];
      buttons[slot] = buttons[last];
      shiftFlags[slot] = shiftFlags[last];
      movedFlags[slot] = movedFlags[last];
    }
    activeCount -= 1;
    state.activePointers = activeCount;
    if (activeCount >= 2) updatePinchBaseline();
    else prevPinchDist = 0;
  }

  /** @param {WheelEvent} event */
  function onWheel(event) {
    if (typeof event.preventDefault === 'function') event.preventDefault();
    const scale = event.deltaMode === 1 ? 16 : 1;
    state.zoomDelta += event.deltaY * scale * 0.0015;
  }

  /** @param {Event} event */
  function onContextMenu(event) {
    if (typeof event.preventDefault === 'function') event.preventDefault();
  }

  if (target && typeof target.addEventListener === 'function') {
    target.addEventListener('pointerdown', onPointerDown);
    target.addEventListener('pointermove', onPointerMove);
    target.addEventListener('pointerup', onPointerUp);
    target.addEventListener('pointercancel', onPointerUp);
    target.addEventListener('wheel', onWheel, { passive: false });
    target.addEventListener('contextmenu', onContextMenu);
  }

  function resetDeltas() {
    state.orbitDeltaX = 0;
    state.orbitDeltaY = 0;
    state.panDeltaX = 0;
    state.panDeltaY = 0;
    state.zoomDelta = 0;
    state.hasTap = false;
  }

  function destroy() {
    if (target && typeof target.removeEventListener === 'function') {
      target.removeEventListener('pointerdown', onPointerDown);
      target.removeEventListener('pointermove', onPointerMove);
      target.removeEventListener('pointerup', onPointerUp);
      target.removeEventListener('pointercancel', onPointerUp);
      target.removeEventListener('wheel', onWheel);
      target.removeEventListener('contextmenu', onContextMenu);
    }
  }

  return {
    state,
    resetDeltas,
    destroy,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onWheel,
  };
}
