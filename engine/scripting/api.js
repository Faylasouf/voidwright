export const SCRIPT_API_VERSION = '1.0';
export const SCRIPT_API_MAJOR = 1;

/**
 * Checks whether a script's requested engine API version is supported.
 * @param {string} version Semver major.minor string (e.g. "1.0").
 * @returns {boolean}
 */
export function isApiVersionSupported(version) {
  if (typeof version !== 'string') return false;
  const match = /^(\d+)\.(\d+)$/.exec(version);
  if (!match) return false;
  return Number(match[1]) === SCRIPT_API_MAJOR;
}

/**
 * Creates a small, frozen, versioned engine API for game scripts (M9.2).
 * Exposes only entity transforms and read-only input state; never exposes DOM,
 * network APIs, or internal engine objects.
 *
 * @param {{
 *   getScene: () => object,
 *   getInputState: () => object | null,
 * }} bindings
 */
export function createScriptApi({ getScene, getInputState }) {
  function resolveIndex(entityId) {
    const scene = getScene();
    if (!scene || !scene.entityIndexById) return -1;
    const idx = scene.entityIndexById.get(entityId);
    return idx === undefined ? -1 : idx;
  }

  const entities = Object.freeze({
    list() {
      const scene = getScene();
      return scene && Array.isArray(scene.ids) ? scene.ids.slice() : [];
    },
    get(entityId) {
      const idx = resolveIndex(entityId);
      if (idx < 0) return null;
      const scene = getScene();
      const p = idx * 3;
      const r = idx * 4;
      return Object.freeze({
        id: entityId,
        position: Object.freeze([scene.position[p], scene.position[p + 1], scene.position[p + 2]]),
        rotation: Object.freeze([scene.rotation[r], scene.rotation[r + 1], scene.rotation[r + 2], scene.rotation[r + 3]]),
        scale: Object.freeze([scene.scale[p], scene.scale[p + 1], scene.scale[p + 2]]),
      });
    },
    setPosition(entityId, x, y, z) {
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return false;
      const idx = resolveIndex(entityId);
      if (idx < 0) return false;
      const scene = getScene();
      const p = idx * 3;
      scene.position[p] = x;
      scene.position[p + 1] = y;
      scene.position[p + 2] = z;
      return true;
    },
    setRotation(entityId, x, y, z, w) {
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z) || !Number.isFinite(w)) return false;
      const idx = resolveIndex(entityId);
      if (idx < 0) return false;
      const scene = getScene();
      const len = Math.hypot(x, y, z, w) || 1;
      const r = idx * 4;
      scene.rotation[r] = x / len;
      scene.rotation[r + 1] = y / len;
      scene.rotation[r + 2] = z / len;
      scene.rotation[r + 3] = w / len;
      return true;
    },
    setScale(entityId, x, y, z) {
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return false;
      const idx = resolveIndex(entityId);
      if (idx < 0) return false;
      const scene = getScene();
      const p = idx * 3;
      scene.scale[p] = x;
      scene.scale[p + 1] = y;
      scene.scale[p + 2] = z;
      scene.boundingRadius[idx] = Math.max(Math.abs(x), Math.abs(y), Math.abs(z));
      return true;
    },
  });

  const input = Object.freeze({
    get orbitDeltaX() { const s = getInputState(); return s ? s.orbitDeltaX : 0; },
    get orbitDeltaY() { const s = getInputState(); return s ? s.orbitDeltaY : 0; },
    get panDeltaX() { const s = getInputState(); return s ? s.panDeltaX : 0; },
    get panDeltaY() { const s = getInputState(); return s ? s.panDeltaY : 0; },
    get zoomDelta() { const s = getInputState(); return s ? s.zoomDelta : 0; },
    get hasTap() { const s = getInputState(); return Boolean(s && s.hasTap); },
    get tapX() { const s = getInputState(); return s ? s.tapX : 0; },
    get tapY() { const s = getInputState(); return s ? s.tapY : 0; },
    get activePointers() { const s = getInputState(); return s ? s.activePointers : 0; },
  });

  return Object.freeze({
    version: SCRIPT_API_VERSION,
    entities,
    input,
  });
}
