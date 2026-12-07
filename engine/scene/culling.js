import { testSphere } from '../math/frustum.js';

/**
 * Culls scene entities against a camera-relative view-projection frustum.
 * Writes visible entity indices into a preallocated typed array with zero allocations.
 *
 * @param {object} scene Runtime SoA scene.
 * @param {Float32Array} frustum 24-float frustum planes from frustum.fromViewProj.
 * @param {number} camX 64-bit camera X.
 * @param {number} camY 64-bit camera Y.
 * @param {number} camZ 64-bit camera Z.
 * @param {Int32Array | Uint16Array} outVisibleIds Preallocated destination buffer.
 * @returns {number} Number of visible entities written.
 */
export function cullScene(scene, frustum, camX, camY, camZ, outVisibleIds) {
  const count = scene.count;
  const wPos = scene.worldPosition;
  const radii = scene.boundingRadius;
  const limit = Math.min(count, outVisibleIds.length);
  let written = 0;

  for (let i = 0; i < count; i += 1) {
    const pOff = i * 3;
    const rx = wPos[pOff] - camX;
    const ry = wPos[pOff + 1] - camY;
    const rz = wPos[pOff + 2] - camZ;
    if (testSphere(frustum, rx, ry, rz, radii[i])) {
      if (written < limit) {
        outVisibleIds[written] = i;
        written += 1;
      }
    }
  }
  return written;
}

/**
 * M6.2: Culls, computes projected-size LOD detail (4/3/2/1, skipping < 1 px),
 * packs integer sort keys (material, kind/mesh, depth bucket), and sorts in-place
 * with zero per-frame allocations.
 *
 * @param {object} scene Runtime SoA scene.
 * @param {Float32Array} frustum 24-float frustum planes.
 * @param {number} camX
 * @param {number} camY
 * @param {number} camZ
 * @param {number} viewportHeightPx Viewport height in pixels for projected-size LOD.
 * @param {number} fovYRad Camera vertical FOV in radians.
 * @param {{ ids: Int32Array, lods: Uint8Array, keys: Uint32Array }} outQueue Preallocated buffers.
 * @returns {number} Number of visible entities after culling and sub-pixel skipping.
 */
export function buildRenderQueue(scene, frustum, camX, camY, camZ, viewportHeightPx, fovYRad, outQueue) {
  const count = scene.count;
  const wPos = scene.worldPosition;
  const radii = scene.boundingRadius;
  const kinds = scene.kind;
  const matIds = scene.materialId;

  const outIds = outQueue.ids;
  const outLods = outQueue.lods;
  const outKeys = outQueue.keys;
  const limit = Math.min(count, outIds.length);

  const projScale = viewportHeightPx / (2 * Math.tan(fovYRad * 0.5));
  let written = 0;

  for (let i = 0; i < count; i += 1) {
    const pOff = i * 3;
    const rx = wPos[pOff] - camX;
    const ry = wPos[pOff + 1] - camY;
    const rz = wPos[pOff + 2] - camZ;
    const radius = radii[i];

    if (!testSphere(frustum, rx, ry, rz, radius)) continue;

    const dist = Math.hypot(rx, ry, rz);
    const projectedPx = dist > 0.001 ? (radius * 2 * projScale) / dist : viewportHeightPx;
    if (projectedPx < 1.0) continue; // Skip sub-pixel entities

    const lod = projectedPx >= 96 ? 4 : projectedPx >= 36 ? 3 : projectedPx >= 12 ? 2 : 1;
    const depthBucket = Math.min(255, (dist * 0.5) | 0);
    // Packed 32-bit key: [material 8b][kind 4b][lod 4b][depth 8b]
    const key = (((matIds[i] & 0xff) << 16) | ((kinds[i] & 0x0f) << 12) | ((lod & 0x0f) << 8) | depthBucket) >>> 0;

    if (written < limit) {
      outIds[written] = i;
      outLods[written] = lod;
      outKeys[written] = key;
      written += 1;
    }
  }

  // In-place shell sort (zero allocation, fast on nearly-sorted or 2,000-entity queues)
  for (let gap = written >> 1; gap > 0; gap >>= 1) {
    for (let i = gap; i < written; i += 1) {
      const key = outKeys[i];
      const id = outIds[i];
      const lod = outLods[i];
      let j = i;
      while (j >= gap && outKeys[j - gap] > key) {
        outKeys[j] = outKeys[j - gap];
        outIds[j] = outIds[j - gap];
        outLods[j] = outLods[j - gap];
        j -= gap;
      }
      outKeys[j] = key;
      outIds[j] = id;
      outLods[j] = lod;
    }
  }

  return written;
}
