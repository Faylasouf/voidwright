import { RingAverage } from '../core/timing.js';

const DEFAULT_UPDATE_INTERVAL_MS = 250;
const DEFAULT_SAMPLE_WINDOW = 60;
const THREE_FINGER_TAP_MAX_MOVE_PX = 16;
const THREE_FINGER_TAP_MAX_DURATION_MS = 350;

/**
 * Creates a zero-allocation-per-frame debug HUD controller and tiny DOM overlay.
 * Displays fps, frame ms (avg and max), draw calls, triangles, render scale, and tier.
 * Toggles with the `H` key or a 3-finger tap, updating at most 4 times per second.
 *
 * @param {{
 *   container?: HTMLElement | null,
 *   doc?: Document | null,
 *   win?: Window | null,
 *   initiallyVisible?: boolean,
 *   updateIntervalMs?: number,
 *   sampleWindow?: number,
 * }} [options]
 */
export function createDebugHud({
  container = null,
  doc = null,
  win = null,
  initiallyVisible = false,
  updateIntervalMs = DEFAULT_UPDATE_INTERVAL_MS,
  sampleWindow = DEFAULT_SAMPLE_WINDOW,
} = {}) {
  const frameAvg = new RingAverage(sampleWindow);
  const frameWindow = new Float64Array(sampleWindow);
  let windowWriteIndex = 0;
  let windowCount = 0;
  let maxFrameMs = 0;

  let visible = Boolean(initiallyVisible);
  let lastRenderTimeMs = -Infinity;
  let activeThreeFinger = false;
  let threeFingerStartMs = 0;
  const touchStartX = new Float32Array(3);
  const touchStartY = new Float32Array(3);

  const ownerDoc = doc || (container ? container.ownerDocument : null);
  const ownerWin = win || (ownerDoc ? ownerDoc.defaultView : null);

  let root = null;
  let fpsVal = null;
  let msVal = null;
  let drawsVal = null;
  let trisVal = null;
  let scaleVal = null;
  let tierVal = null;

  if (ownerDoc && container) {
    root = ownerDoc.createElement('aside');
    root.className = 'vw-debug-hud';
    root.setAttribute('aria-label', 'Performance HUD');
    root.hidden = !visible;

    const addRow = (labelText) => {
      const row = ownerDoc.createElement('div');
      row.className = 'vw-debug-hud-row';
      const label = ownerDoc.createElement('span');
      label.className = 'vw-debug-hud-label';
      label.textContent = labelText;
      const value = ownerDoc.createElement('span');
      value.className = 'vw-debug-hud-value';
      value.textContent = '0';
      row.appendChild(label);
      row.appendChild(value);
      root.appendChild(row);
      return value;
    };

    fpsVal = addRow('FPS');
    msVal = addRow('MS');
    drawsVal = addRow('DRAWS');
    trisVal = addRow('TRIS');
    scaleVal = addRow('SCALE');
    tierVal = addRow('TIER');

    container.appendChild(root);
  }

  /** @param {boolean} nextVisible */
  function setVisible(nextVisible) {
    visible = Boolean(nextVisible);
    if (root) root.hidden = !visible;
  }

  function toggle() {
    setVisible(!visible);
    return visible;
  }

  function isVisible() {
    return visible;
  }

  /**
   * Records a frame delta in milliseconds without allocating.
   * @param {number} frameMs Frame duration in milliseconds.
   */
  function recordFrame(frameMs) {
    if (!Number.isFinite(frameMs) || frameMs < 0) return;
    frameAvg.add(frameMs);
    frameWindow[windowWriteIndex] = frameMs;
    windowWriteIndex += 1;
    if (windowWriteIndex === sampleWindow) windowWriteIndex = 0;
    if (windowCount < sampleWindow) windowCount += 1;

    let peak = 0;
    for (let i = 0; i < windowCount; i += 1) {
      const sample = frameWindow[i];
      if (sample > peak) peak = sample;
    }
    maxFrameMs = peak;
  }

  /**
   * Updates the DOM overlay if visible and at least updateIntervalMs has elapsed.
   * @param {number} nowMs Monotonic timestamp in milliseconds.
   * @param {{ drawCalls: number, triangles: number, renderScale: number, tier: number | string }} stats
   * @returns {boolean} True when the HUD text was refreshed.
   */
  function refresh(nowMs, stats) {
    if (!visible) return false;
    if (nowMs - lastRenderTimeMs < updateIntervalMs) return false;
    lastRenderTimeMs = nowMs;

    if (root) {
      const avgMs = frameAvg.average;
      const fps = avgMs > 0 ? 1000 / avgMs : 0;
      fpsVal.textContent = fps.toFixed(1);
      msVal.textContent = `${avgMs.toFixed(1)} / ${maxFrameMs.toFixed(1)}`;
      drawsVal.textContent = String(stats.drawCalls | 0);
      trisVal.textContent = String(stats.triangles | 0);
      scaleVal.textContent = Number(stats.renderScale).toFixed(2);
      tierVal.textContent = String(stats.tier);
    }
    return true;
  }

  /** @param {KeyboardEvent} event */
  function onKeyDown(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const tag = event.target && event.target.tagName ? event.target.tagName.toUpperCase() : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (event.key === 'h' || event.key === 'H') {
      toggle();
    }
  }

  /** @param {TouchEvent} event */
  function onTouchStart(event) {
    const touches = event.touches;
    if (!touches) return;
    if (touches.length === 3) {
      activeThreeFinger = true;
      threeFingerStartMs = event.timeStamp || 0;
      for (let i = 0; i < 3; i += 1) {
        touchStartX[i] = touches[i].clientX;
        touchStartY[i] = touches[i].clientY;
      }
    } else if (touches.length > 3) {
      activeThreeFinger = false;
    }
  }

  /** @param {TouchEvent} event */
  function onTouchMove(event) {
    if (!activeThreeFinger || !event.touches || event.touches.length !== 3) return;
    for (let i = 0; i < 3; i += 1) {
      const dx = event.touches[i].clientX - touchStartX[i];
      const dy = event.touches[i].clientY - touchStartY[i];
      if (dx * dx + dy * dy > THREE_FINGER_TAP_MAX_MOVE_PX * THREE_FINGER_TAP_MAX_MOVE_PX) {
        activeThreeFinger = false;
        return;
      }
    }
  }

  /** @param {TouchEvent} event */
  function onTouchEnd(event) {
    if (!activeThreeFinger) return;
    const remaining = event.touches ? event.touches.length : 0;
    if (remaining === 0) {
      const elapsed = (event.timeStamp || 0) - threeFingerStartMs;
      activeThreeFinger = false;
      if (elapsed <= THREE_FINGER_TAP_MAX_DURATION_MS) {
        toggle();
      }
    }
  }

  if (ownerWin && typeof ownerWin.addEventListener === 'function') {
    ownerWin.addEventListener('keydown', onKeyDown);
  }
  if (container && typeof container.addEventListener === 'function') {
    container.addEventListener('touchstart', onTouchStart, { passive: true });
    container.addEventListener('touchmove', onTouchMove, { passive: true });
    container.addEventListener('touchend', onTouchEnd, { passive: true });
  }

  function destroy() {
    if (ownerWin && typeof ownerWin.removeEventListener === 'function') {
      ownerWin.removeEventListener('keydown', onKeyDown);
    }
    if (container && typeof container.removeEventListener === 'function') {
      container.removeEventListener('touchstart', onTouchStart);
      container.removeEventListener('touchmove', onTouchMove);
      container.removeEventListener('touchend', onTouchEnd);
    }
    if (root && root.parentNode) {
      root.parentNode.removeChild(root);
    }
  }

  return {
    recordFrame,
    refresh,
    toggle,
    setVisible,
    isVisible,
    destroy,
    get averageFrameMs() { return frameAvg.average; },
    get maxFrameMs() { return maxFrameMs; },
  };
}
