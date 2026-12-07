/**
 * Pure CPU ray-vs-bounding-sphere picking (no GPU readback, per docs/modules/editor/shell-inspector.md).
 */

/**
 * Computes a normalized camera-relative ray direction from NDC coordinates (-1..1).
 * @param {Float32Array} outDir 3-element output vector.
 * @param {Float32Array} invViewProj Inverse view-projection matrix.
 * @param {number} ndcX [-1, 1] left-to-right.
 * @param {number} ndcY [-1, 1] bottom-to-top.
 * @returns {Float32Array}
 */
export function rayFromNdc(outDir, invViewProj, ndcX, ndcY) {
  const m = invViewProj;
  const x = m[0] * ndcX + m[4] * ndcY + m[12];
  const y = m[1] * ndcX + m[5] * ndcY + m[13];
  const z = m[2] * ndcX + m[6] * ndcY + m[14];
  const w = m[3] * ndcX + m[7] * ndcY + m[15];
  const invW = w !== 0 ? 1 / w : 1;
  const rx = x * invW;
  const ry = y * invW;
  const rz = z * invW;
  const invLen = 1 / (Math.hypot(rx, ry, rz) || 1);
  outDir[0] = rx * invLen;
  outDir[1] = ry * invLen;
  outDir[2] = rz * invLen;
  return outDir;
}

/**
 * Tests a ray starting at the camera origin (0,0,0) with unit direction `dir`
 * against a sphere centered at `(cx, cy, cz)` with `radius`.
 * @returns {number} Hit distance >= 0, or -1 if no hit.
 */
export function intersectRaySphere(dirX, dirY, dirZ, cx, cy, cz, radius) {
  const b = cx * dirX + cy * dirY + cz * dirZ;
  const c = cx * cx + cy * cy + cz * cz - radius * radius;
  if (c > 0 && b < 0) return -1;
  const discr = b * b - c;
  if (discr < 0) return -1;
  const t = b - Math.sqrt(discr);
  return t >= 0 ? t : 0;
}

const scratchRay = new Float32Array(3);

/**
 * Picks the nearest entity whose bounding sphere intersects the screen ray.
 * @param {object} scene Runtime SoA scene.
 * @param {Float32Array} invViewProj Inverse view-projection matrix.
 * @param {Float64Array} camPos 64-bit camera world position.
 * @param {number} ndcX Normalized device X in [-1, 1].
 * @param {number} ndcY Normalized device Y in [-1, 1].
 * @returns {{ entityIndex: number, entityId: string, distance: number } | null}
 */
export function pickEntity(scene, invViewProj, camPos, ndcX, ndcY) {
  if (!scene || scene.count === 0) return null;
  rayFromNdc(scratchRay, invViewProj, ndcX, ndcY);
  const dx = scratchRay[0];
  const dy = scratchRay[1];
  const dz = scratchRay[2];

  const wPos = scene.worldPosition;
  const radii = scene.boundingRadius;
  let bestIdx = -1;
  let bestDist = Infinity;

  for (let i = 0; i < scene.count; i += 1) {
    const pOff = i * 3;
    const rx = wPos[pOff] - camPos[0];
    const ry = wPos[pOff + 1] - camPos[1];
    const rz = wPos[pOff + 2] - camPos[2];
    const hitRadius = Math.max(0.45, radii[i]);
    const dist = intersectRaySphere(dx, dy, dz, rx, ry, rz, hitRadius);
    if (dist >= 0 && dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }

  if (bestIdx < 0) return null;
  return {
    entityIndex: bestIdx,
    entityId: scene.ids[bestIdx],
    distance: bestDist,
  };
}
