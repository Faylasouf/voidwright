/**
 * Viewport tool, coordinate space, pivot mode, and snapping state manager.
 * Pure ES module with zero DOM dependencies and deterministic state updates.
 */

export const VIEWPORT_TOOLS = Object.freeze(['select', 'move', 'rotate', 'scale']);
export const COORDINATE_SPACES = Object.freeze(['world', 'local']);
export const PIVOT_MODES = Object.freeze(['center', 'pivot']);

export const DEFAULT_SNAP_CONFIG = Object.freeze({
  enabled: false,
  translateStep: 0.5,
  rotateDeg: 15,
  scaleStep: 0.1,
});

const VALID_TOOLS = new Set(VIEWPORT_TOOLS);
const VALID_SPACES = new Set(COORDINATE_SPACES);
const VALID_PIVOTS = new Set(PIVOT_MODES);

function isPositiveFinite(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

/**
 * Creates a reactive viewport state container for the 3D editor.
 *
 * @param {{
 *   tool?: 'select' | 'move' | 'rotate' | 'scale',
 *   space?: 'world' | 'local',
 *   pivot?: 'center' | 'pivot',
 *   snap?: { enabled?: boolean, translateStep?: number, rotateDeg?: number, scaleStep?: number },
 * }} [initial]
 */
export function createViewportState(initial = {}) {
  let tool = VALID_TOOLS.has(initial.tool) ? initial.tool : 'select';
  let space = VALID_SPACES.has(initial.space) ? initial.space : 'world';
  let pivot = VALID_PIVOTS.has(initial.pivot) ? initial.pivot : 'center';

  const initSnap = initial.snap && typeof initial.snap === 'object' ? initial.snap : {};
  const snap = {
    enabled: typeof initSnap.enabled === 'boolean' ? initSnap.enabled : DEFAULT_SNAP_CONFIG.enabled,
    translateStep: isPositiveFinite(initSnap.translateStep) ? initSnap.translateStep : DEFAULT_SNAP_CONFIG.translateStep,
    rotateDeg: isPositiveFinite(initSnap.rotateDeg) && initSnap.rotateDeg <= 360 ? initSnap.rotateDeg : DEFAULT_SNAP_CONFIG.rotateDeg,
    scaleStep: isPositiveFinite(initSnap.scaleStep) ? initSnap.scaleStep : DEFAULT_SNAP_CONFIG.scaleStep,
  };

  /** @type {Set<(state: ReturnType<typeof getState>) => void>} */
  const listeners = new Set();

  function getSnapConfig() {
    return {
      enabled: snap.enabled,
      translateStep: snap.translateStep,
      rotateDeg: snap.rotateDeg,
      scaleStep: snap.scaleStep,
    };
  }

  function getState() {
    return {
      tool,
      space,
      pivot,
      snap: getSnapConfig(),
    };
  }

  function notify() {
    if (listeners.size === 0) return;
    const snapshot = getState();
    for (const fn of listeners) {
      fn(snapshot);
    }
  }

  /** @param {'select' | 'move' | 'rotate' | 'scale'} nextTool */
  function setTool(nextTool) {
    if (!VALID_TOOLS.has(nextTool)) return false;
    if (tool === nextTool) return true;
    tool = nextTool;
    notify();
    return true;
  }

  function getTool() {
    return tool;
  }

  /** @param {'world' | 'local'} nextSpace */
  function setSpace(nextSpace) {
    if (!VALID_SPACES.has(nextSpace)) return false;
    if (space === nextSpace) return true;
    space = nextSpace;
    notify();
    return true;
  }

  function toggleSpace() {
    space = space === 'world' ? 'local' : 'world';
    notify();
    return space;
  }

  function getSpace() {
    return space;
  }

  /** @param {'center' | 'pivot'} nextPivot */
  function setPivot(nextPivot) {
    if (!VALID_PIVOTS.has(nextPivot)) return false;
    if (pivot === nextPivot) return true;
    pivot = nextPivot;
    notify();
    return true;
  }

  function togglePivot() {
    pivot = pivot === 'center' ? 'pivot' : 'center';
    notify();
    return pivot;
  }

  function getPivot() {
    return pivot;
  }

  /** @param {boolean} enabled */
  function setSnapEnabled(enabled) {
    const next = Boolean(enabled);
    if (snap.enabled === next) return snap.enabled;
    snap.enabled = next;
    notify();
    return snap.enabled;
  }

  function toggleSnap() {
    snap.enabled = !snap.enabled;
    notify();
    return snap.enabled;
  }

  /** @param {number} step */
  function setTranslateStep(step) {
    if (!isPositiveFinite(step)) return false;
    if (snap.translateStep === step) return true;
    snap.translateStep = step;
    notify();
    return true;
  }

  /** @param {number} deg */
  function setRotateDeg(deg) {
    if (!isPositiveFinite(deg) || deg > 360) return false;
    if (snap.rotateDeg === deg) return true;
    snap.rotateDeg = deg;
    notify();
    return true;
  }

  /** @param {number} step */
  function setScaleStep(step) {
    if (!isPositiveFinite(step)) return false;
    if (snap.scaleStep === step) return true;
    snap.scaleStep = step;
    notify();
    return true;
  }

  /**
   * Subscribes to viewport state changes.
   * @param {(state: ReturnType<typeof getState>) => void} fn
   * @returns {() => void} Unsubscribe function.
   */
  function subscribe(fn) {
    if (typeof fn !== 'function') {
      throw new TypeError('Viewport state subscriber must be a function');
    }
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }

  return {
    setTool,
    getTool,
    setSpace,
    toggleSpace,
    getSpace,
    setPivot,
    togglePivot,
    getPivot,
    setSnapEnabled,
    toggleSnap,
    setTranslateStep,
    setRotateDeg,
    setScaleStep,
    getSnapConfig,
    getState,
    subscribe,
  };
}
