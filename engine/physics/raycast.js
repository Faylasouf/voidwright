/**
 * @fileoverview Allocation-free raycast against sphere and AABB colliders.
 * Writes [dist, nx, ny, nz, colliderIdx] into Float64Array(5).
 */

import { SHAPE_AABB, SHAPE_SPHERE } from './colliders.js';

/**
 * Raycasts against all colliders in a store.
 * @param {object} store ColliderStore.
 * @param {number} ox Ray origin X.
 * @param {number} oy Ray origin Y.
 * @param {number} oz Ray origin Z.
 * @param {number} dx Ray unit direction X.
 * @param {number} dy Ray unit direction Y.
 * @param {number} dz Ray unit direction Z.
 * @param {number} maxDist Maximum hit distance.
 * @param {Float64Array} outHit Preallocated Float64Array(5): [dist, nx, ny, nz, colliderIdx].
 * @returns {boolean} True if hit.
 */
export function raycastColliders(store, ox, oy, oz, dx, dy, dz, maxDist, outHit) {
  let bestDist = maxDist;
  let bestIdx = -1;
  let bnx = 0, bny = 0, bnz = 0;

  const count = store.count;
  const center = store.center;
  const radii = store.radius;
  const half = store.halfExtents;
  const shape = store.shape;

  for (let i = 0; i < count; i += 1) {
    const i3 = i * 3;
    const cx = center[i3];
    const cy = center[i3 + 1];
    const cz = center[i3 + 2];

    if (shape[i] === SHAPE_SPHERE) {
      const mx = ox - cx;
      const my = oy - cy;
      const mz = oz - cz;
      const b = mx * dx + my * dy + mz * dz;
      const c = mx * mx + my * my + mz * mz - radii[i] * radii[i];
      if (c > 0 && b > 0) continue;
      const discr = b * b - c;
      if (discr < 0) continue;
      let t = -b - Math.sqrt(discr);
      if (t < 0) t = 0;
      if (t < bestDist) {
        bestDist = t;
        bestIdx = i;
        const hx = ox + dx * t - cx;
        const hy = oy + dy * t - cy;
        const hz = oz + dz * t - cz;
        const inv = 1 / (Math.hypot(hx, hy, hz) || 1);
        bnx = hx * inv; bny = hy * inv; bnz = hz * inv;
      }
    } else if (shape[i] === SHAPE_AABB) {
      let tmin = 0;
      let tmax = bestDist;
      let nx = 0, ny = 0, nz = 0;
      let hit = true;

      for (let axis = 0; axis < 3; axis += 1) {
        const o = axis === 0 ? ox : axis === 1 ? oy : oz;
        const d = axis === 0 ? dx : axis === 1 ? dy : dz;
        const c = center[i3 + axis];
        const h = half[i3 + axis];
        const minB = c - h;
        const maxB = c + h;
        if (Math.abs(d) < 1e-12) {
          if (o < minB || o > maxB) { hit = false; break; }
        } else {
          const invD = 1 / d;
          let t1 = (minB - o) * invD;
          let t2 = (maxB - o) * invD;
          let sign = -1;
          if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; sign = 1; }
          if (t1 > tmin) {
            tmin = t1;
            nx = axis === 0 ? sign : 0;
            ny = axis === 1 ? sign : 0;
            nz = axis === 2 ? sign : 0;
          }
          if (t2 < tmax) tmax = t2;
          if (tmin > tmax) { hit = false; break; }
        }
      }

      if (hit && tmin < bestDist) {
        bestDist = tmin;
        bestIdx = i;
        bnx = nx; bny = ny; bnz = nz;
      }
    }
  }

  if (bestIdx < 0) return false;
  outHit[0] = bestDist;
  outHit[1] = bnx;
  outHit[2] = bny;
  outHit[3] = bnz;
  outHit[4] = bestIdx;
  return true;
}
