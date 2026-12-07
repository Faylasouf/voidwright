/**
 * Workspace layout and preferences store for the Voidwright editor.
 * Provides clamped panel dimensions, collapsible side/bottom panels, tab state,
 * pub/sub notifications, and quota-safe persistence that degrades silently to in-memory storage.
 */

const DEFAULT_KEY = 'voidwright.editor.layout.v1';

export const DEFAULT_LAYOUT = Object.freeze({
  leftWidth: 250,
  rightWidth: 290,
  bottomHeight: 190,
  leftCollapsed: false,
  rightCollapsed: false,
  bottomCollapsed: false,
  activeBottomTab: 'console',
  activeInspectorTab: 'entity',
  showGrid: true,
  showHud: false,
});

export const LAYOUT_BOUNDS = Object.freeze({
  leftWidth: Object.freeze({ min: 180, max: 480 }),
  rightWidth: Object.freeze({ min: 220, max: 520 }),
  bottomHeight: Object.freeze({ min: 100, max: 420 }),
});

/**
 * Clamps a numeric pixel value to [min, max], returning fallback if non-finite.
 * @param {unknown} value
 * @param {number} min
 * @param {number} max
 * @param {number} fallback
 * @returns {number}
 */
function clampPx(value, min, max, fallback) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.round(Math.max(min, Math.min(max, value)));
}

/**
 * Resolves a storage backend (custom mock, globalThis.localStorage, or null).
 * @param {unknown} custom
 */
function resolveStorage(custom) {
  if (custom === null) return null;
  if (custom && typeof custom.getItem === 'function' && typeof custom.setItem === 'function') {
    return custom;
  }
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch (_) {
    // Ignore SecurityError or unavailable storage
  }
  return null;
}

/**
 * Sanitizes a raw persisted layout object into a valid state snapshot.
 * @param {unknown} raw
 */
function sanitizeLayout(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return {
    leftWidth: clampPx(src.leftWidth, LAYOUT_BOUNDS.leftWidth.min, LAYOUT_BOUNDS.leftWidth.max, DEFAULT_LAYOUT.leftWidth),
    rightWidth: clampPx(src.rightWidth, LAYOUT_BOUNDS.rightWidth.min, LAYOUT_BOUNDS.rightWidth.max, DEFAULT_LAYOUT.rightWidth),
    bottomHeight: clampPx(src.bottomHeight, LAYOUT_BOUNDS.bottomHeight.min, LAYOUT_BOUNDS.bottomHeight.max, DEFAULT_LAYOUT.bottomHeight),
    leftCollapsed: typeof src.leftCollapsed === 'boolean' ? src.leftCollapsed : DEFAULT_LAYOUT.leftCollapsed,
    rightCollapsed: typeof src.rightCollapsed === 'boolean' ? src.rightCollapsed : DEFAULT_LAYOUT.rightCollapsed,
    bottomCollapsed: typeof src.bottomCollapsed === 'boolean' ? src.bottomCollapsed : DEFAULT_LAYOUT.bottomCollapsed,
    activeBottomTab: typeof src.activeBottomTab === 'string' && src.activeBottomTab.trim().length > 0
      ? src.activeBottomTab.trim()
      : DEFAULT_LAYOUT.activeBottomTab,
    activeInspectorTab: typeof src.activeInspectorTab === 'string' && src.activeInspectorTab.trim().length > 0
      ? src.activeInspectorTab.trim()
      : DEFAULT_LAYOUT.activeInspectorTab,
    showGrid: typeof src.showGrid === 'boolean' ? src.showGrid : DEFAULT_LAYOUT.showGrid,
    showHud: typeof src.showHud === 'boolean' ? src.showHud : DEFAULT_LAYOUT.showHud,
  };
}

/**
 * Creates a persistent, clamped workspace layout store.
 * @param {{ storage?: { getItem: (k: string) => string | null, setItem: (k: string, v: string) => void } | null, key?: string }} [options]
 */
export function createLayoutStore({ storage, key = DEFAULT_KEY } = {}) {
  const store = resolveStorage(storage);
  const listeners = new Set();

  function loadInitial() {
    if (!store) return { ...DEFAULT_LAYOUT };
    try {
      const raw = store.getItem(key);
      if (!raw) return { ...DEFAULT_LAYOUT };
      return sanitizeLayout(JSON.parse(raw));
    } catch (_) {
      return { ...DEFAULT_LAYOUT };
    }
  }

  let state = loadInitial();

  function persist() {
    if (!store) return false;
    try {
      store.setItem(key, JSON.stringify(state));
      return true;
    } catch (_) {
      return false; // QuotaExceededError or SecurityError handled silently
    }
  }

  function commit(nextState) {
    state = nextState;
    persist();
    const snapshot = { ...state };
    for (const fn of listeners) {
      fn(snapshot);
    }
    return snapshot;
  }

  return {
    getState() {
      return { ...state };
    },
    setLeftWidth(px) {
      const leftWidth = clampPx(px, LAYOUT_BOUNDS.leftWidth.min, LAYOUT_BOUNDS.leftWidth.max, state.leftWidth);
      return commit({ ...state, leftWidth });
    },
    setRightWidth(px) {
      const rightWidth = clampPx(px, LAYOUT_BOUNDS.rightWidth.min, LAYOUT_BOUNDS.rightWidth.max, state.rightWidth);
      return commit({ ...state, rightWidth });
    },
    setBottomHeight(px) {
      const bottomHeight = clampPx(px, LAYOUT_BOUNDS.bottomHeight.min, LAYOUT_BOUNDS.bottomHeight.max, state.bottomHeight);
      return commit({ ...state, bottomHeight });
    },
    toggleLeftCollapsed() {
      return commit({ ...state, leftCollapsed: !state.leftCollapsed });
    },
    toggleRightCollapsed() {
      return commit({ ...state, rightCollapsed: !state.rightCollapsed });
    },
    setLeftCollapsed(collapsed) {
      return commit({ ...state, leftCollapsed: Boolean(collapsed) });
    },
    setRightCollapsed(collapsed) {
      return commit({ ...state, rightCollapsed: Boolean(collapsed) });
    },
    toggleBottomCollapsed() {
      return commit({ ...state, bottomCollapsed: !state.bottomCollapsed });
    },
    setActiveBottomTab(tab) {
      if (typeof tab !== 'string' || tab.trim().length === 0) return { ...state };
      return commit({ ...state, activeBottomTab: tab.trim() });
    },
    setActiveInspectorTab(tab) {
      if (typeof tab !== 'string' || tab.trim().length === 0) return { ...state };
      return commit({ ...state, activeInspectorTab: tab.trim() });
    },
    setShowGrid(showGrid) {
      return commit({ ...state, showGrid: Boolean(showGrid) });
    },
    setShowHud(showHud) {
      return commit({ ...state, showHud: Boolean(showHud) });
    },
    reset() {
      return commit({ ...DEFAULT_LAYOUT });
    },
    subscribe(fn) {
      if (typeof fn !== 'function') {
        throw new TypeError('subscribe listener must be a function');
      }
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
  };
}
