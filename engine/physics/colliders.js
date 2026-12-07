/**
 * @fileoverview Fixed-capacity Structure-of-Arrays (SoA) collider tables for Voidwright.
 * Zero per-frame allocations, deterministic layout, plain ES modules.
 */

/** @type {number} Collider shape enum: sphere. */
export const SHAPE_SPHERE = 1;

/** @type {number} Collider shape enum: axis-aligned bounding box (AABB). */
export const SHAPE_AABB = 2;

/**
 * Allocates a fixed-capacity SoA collider store.
 * @param {number} capacity Maximum number of colliders (positive integer).
 */
export function createColliderStore(capacity) {
  if (!Number.isInteger(capacity) || capacity <= 0) {
    throw new RangeError('ColliderStore capacity must be a positive integer');
  }

  const entityIndex = new Int32Array(capacity);
  entityIndex.fill(-1);

  return {
    capacity,
    count: 0,
    center: new Float64Array(capacity * 3),
    offset: new Float32Array(capacity * 3),
    radius: new Float32Array(capacity),
    halfExtents: new Float32Array(capacity * 3),
    shape: new Uint8Array(capacity),
    isTrigger: new Uint8Array(capacity),
    entityIndex,
  };
}

/** Adds a sphere collider to the store. */
export function addSphereCollider(store, entityIndex, cx, cy, cz, radius, isTrigger = 0) {
  const idx = store.count;
  if (idx >= store.capacity) throw new RangeError('ColliderStore capacity exceeded');
  const i3 = idx * 3;
  store.center[i3] = cx;
  store.center[i3 + 1] = cy;
  store.center[i3 + 2] = cz;
  store.offset[i3] = 0;
  store.offset[i3 + 1] = 0;
  store.offset[i3 + 2] = 0;
  store.radius[idx] = radius;
  store.halfExtents[i3] = radius;
  store.halfExtents[i3 + 1] = radius;
  store.halfExtents[i3 + 2] = radius;
  store.shape[idx] = SHAPE_SPHERE;
  store.isTrigger[idx] = isTrigger ? 1 : 0;
  store.entityIndex[idx] = entityIndex;
  store.count = idx + 1;
  return idx;
}

/** Adds an AABB collider to the store. */
export function addAabbCollider(store, entityIndex, cx, cy, cz, hx, hy, hz, isTrigger = 0) {
  const idx = store.count;
  if (idx >= store.capacity) throw new RangeError('ColliderStore capacity exceeded');
  const i3 = idx * 3;
  store.center[i3] = cx;
  store.center[i3 + 1] = cy;
  store.center[i3 + 2] = cz;
  store.offset[i3] = 0;
  store.offset[i3 + 1] = 0;
  store.offset[i3 + 2] = 0;
  store.radius[idx] = 0;
  store.halfExtents[i3] = hx;
  store.halfExtents[i3 + 1] = hy;
  store.halfExtents[i3 + 2] = hz;
  store.shape[idx] = SHAPE_AABB;
  store.isTrigger[idx] = isTrigger ? 1 : 0;
  store.entityIndex[idx] = entityIndex;
  store.count = idx + 1;
  return idx;
}

/** Synchronizes collider world centers from a scene's SoA transform arrays with zero allocations. */
export function syncCollidersFromScene(store, scene) {
  if (!scene) return;
  const count = store.count;
  const center = store.center;
  const offset = store.offset;
  const entityIndex = store.entityIndex;
  const pos = scene.worldPosition || scene.position || scene.positions;
  if (!pos) return;
  for (let i = 0; i < count; i += 1) {
    const e = entityIndex[i];
    if (e < 0) continue;
    const c3 = i * 3;
    const e3 = e * 3;
    center[c3] = pos[e3] + offset[c3];
    center[c3 + 1] = pos[e3 + 1] + offset[c3 + 1];
    center[c3 + 2] = pos[e3 + 2] + offset[c3 + 2];
  }
}
