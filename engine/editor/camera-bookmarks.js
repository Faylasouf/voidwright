/**
 * Camera presets, selection framing calculator, and numbered camera bookmarks.
 * Matches Voidwright's spherical orbit camera conventions (yaw = theta, pitch = pi/2 - phi).
 */

const POLE_EPS = 0.1;

/**
 * Standard orthographic-style camera angle presets.
 * `yaw` aligns with orbit `theta` (0 = +Z front), `pitch` is elevation above horizon
 * clamped inside `±(Math.PI / 2 - 0.1)` to match `engine/input/camera.js` `PHI_MIN`/`PHI_MAX`.
 */
export const CAMERA_PRESETS = Object.freeze({
  iso: Object.freeze({ label: 'Isometric', yaw: Math.PI / 4, pitch: 0.55 }),
  front: Object.freeze({ label: 'Front', yaw: 0, pitch: 0 }),
  back: Object.freeze({ label: 'Back', yaw: Math.PI, pitch: 0 }),
  left: Object.freeze({ label: 'Left', yaw: -Math.PI / 2, pitch: 0 }),
  right: Object.freeze({ label: 'Right', yaw: Math.PI / 2, pitch: 0 }),
  top: Object.freeze({ label: 'Top', yaw: 0, pitch: Math.PI / 2 - POLE_EPS }),
  bottom: Object.freeze({ label: 'Bottom', yaw: 0, pitch: -(Math.PI / 2 - POLE_EPS) }),
});

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function readEntityHalfExtents(entity) {
  const s = entity && entity.scale;
  if (typeof s === 'number' && Number.isFinite(s)) {
    const a = Math.max(0.5, Math.abs(s));
    return [a, a, a];
  }
  if (Array.isArray(s) && s.length === 3) {
    return [
      Number.isFinite(s[0]) ? Math.max(0.5, Math.abs(s[0])) : 1,
      Number.isFinite(s[1]) ? Math.max(0.5, Math.abs(s[1])) : 1,
      Number.isFinite(s[2]) ? Math.max(0.5, Math.abs(s[2])) : 1,
    ];
  }
  return [1, 1, 1];
}

/**
 * Computes a framing orbit target and radius to cleanly view 1 or more entities.
 *
 * @param {Array<{ position?: number[], scale?: number | number[] }>} entities
 * @param {{ fovRad?: number, padding?: number, minRadius?: number, maxRadius?: number }} [options]
 * @returns {{ target: [number, number, number], radius: number }}
 */
export function computeFocusView(
  entities,
  {
    fovRad = Math.PI / 3,
    padding = 1.6,
    minRadius = 4,
    maxRadius = 240,
  } = {},
) {
  const safeMin = Number.isFinite(minRadius) && minRadius > 0 ? minRadius : 4;
  const safeMax = Number.isFinite(maxRadius) && maxRadius >= safeMin ? maxRadius : Math.max(safeMin, 240);
  const safeFov = Number.isFinite(fovRad) && fovRad > 0.05 && fovRad < Math.PI - 0.05 ? fovRad : Math.PI / 3;
  const safePadding = Number.isFinite(padding) && padding > 0 ? padding : 1.6;

  if (!Array.isArray(entities) || entities.length === 0) {
    return {
      target: [0, 0, 0],
      radius: clamp(8, safeMin, safeMax),
    };
  }

  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  let validCount = 0;

  for (let i = 0; i < entities.length; i += 1) {
    const ent = entities[i];
    if (!ent || typeof ent !== 'object') continue;
    const pos = Array.isArray(ent.position) && ent.position.length === 3 ? ent.position : [0, 0, 0];
    const px = Number.isFinite(pos[0]) ? pos[0] : 0;
    const py = Number.isFinite(pos[1]) ? pos[1] : 0;
    const pz = Number.isFinite(pos[2]) ? pos[2] : 0;
    const [hx, hy, hz] = readEntityHalfExtents(ent);

    if (px - hx < minX) minX = px - hx;
    if (py - hy < minY) minY = py - hy;
    if (pz - hz < minZ) minZ = pz - hz;
    if (px + hx > maxX) maxX = px + hx;
    if (py + hy > maxY) maxY = py + hy;
    if (pz + hz > maxZ) maxZ = pz + hz;
    validCount += 1;
  }

  if (validCount === 0) {
    return {
      target: [0, 0, 0],
      radius: clamp(8, safeMin, safeMax),
    };
  }

  const target = [
    (minX + maxX) * 0.5,
    (minY + maxY) * 0.5,
    (minZ + maxZ) * 0.5,
  ];

  const dx = maxX - minX;
  const dy = maxY - minY;
  const dz = maxZ - minZ;
  const boundRadius = Math.hypot(dx, dy, dz) * 0.5;
  const halfSin = Math.sin(safeFov * 0.5);
  const rawRadius = (boundRadius / halfSin) * safePadding;

  return {
    target,
    radius: clamp(rawRadius, safeMin, safeMax),
  };
}

function cloneBookmarkView(view) {
  const out = {};
  if (Array.isArray(view.target) && view.target.length === 3) {
    out.target = [Number(view.target[0]), Number(view.target[1]), Number(view.target[2])];
  }
  if (typeof view.yaw === 'number') out.yaw = view.yaw;
  if (typeof view.pitch === 'number') out.pitch = view.pitch;
  if (typeof view.theta === 'number') out.theta = view.theta;
  if (typeof view.phi === 'number') out.phi = view.phi;
  if (typeof view.radius === 'number') out.radius = view.radius;
  if (typeof view.label === 'string') out.label = view.label;
  return out;
}

function isValidView(view) {
  if (!view || typeof view !== 'object' || Array.isArray(view)) return false;
  if (view.target !== undefined) {
    if (!Array.isArray(view.target) || view.target.length !== 3) return false;
    for (let i = 0; i < 3; i += 1) {
      if (typeof view.target[i] !== 'number' || !Number.isFinite(view.target[i])) return false;
    }
  }
  const numericFields = ['yaw', 'pitch', 'theta', 'phi', 'radius'];
  let hasAnyField = view.target !== undefined;
  for (let i = 0; i < numericFields.length; i += 1) {
    const key = numericFields[i];
    if (view[key] !== undefined) {
      if (typeof view[key] !== 'number' || !Number.isFinite(view[key])) return false;
      hasAnyField = true;
    }
  }
  return hasAnyField;
}

/**
 * Creates a numbered camera bookmark store (`1..maxSlots`).
 *
 * @param {number} [maxSlots=9]
 */
export function createCameraBookmarks(maxSlots = 9) {
  const cap = Number.isInteger(maxSlots) && maxSlots > 0 ? maxSlots : 9;
  /** @type {Map<number, object>} */
  const slots = new Map();

  function isValidSlot(slot) {
    return Number.isInteger(slot) && slot >= 1 && slot <= cap;
  }

  /**
   * Saves a camera view into a numbered slot (`1..maxSlots`).
   * @param {number} slot
   * @param {{ target?: [number, number, number], yaw?: number, pitch?: number, theta?: number, phi?: number, radius?: number, label?: string }} view
   * @returns {boolean}
   */
  function save(slot, view) {
    if (!isValidSlot(slot) || !isValidView(view)) return false;
    slots.set(slot, cloneBookmarkView(view));
    return true;
  }

  /**
   * Recalls a cloned camera view for a slot, or `null` if unset/invalid.
   * @param {number} slot
   */
  function recall(slot) {
    if (!isValidSlot(slot) || !slots.has(slot)) return null;
    return cloneBookmarkView(slots.get(slot));
  }

  /**
   * Removes a saved bookmark from a slot.
   * @param {number} slot
   * @returns {boolean}
   */
  function remove(slot) {
    if (!isValidSlot(slot)) return false;
    return slots.delete(slot);
  }

  /**
   * Lists all saved bookmarks sorted ascending by slot number.
   * @returns {Array<{ slot: number, view: object }>}
   */
  function list() {
    return Array.from(slots.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([slot, view]) => ({ slot, view: cloneBookmarkView(view) }));
  }

  function clear() {
    slots.clear();
  }

  return {
    save,
    recall,
    remove,
    list,
    clear,
  };
}
