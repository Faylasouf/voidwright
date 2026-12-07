/**
 * Extracts normalized left, right, bottom, top, near and far planes from a clip matrix.
 * @param {Float32Array|Float64Array} out 24-slot output frustum.
 * @param {ArrayLike<number>} matrix Column-major view-projection matrix.
 * @returns {Float32Array|Float64Array} out.
 */
export function fromViewProj(out, matrix) {
  const m0 = matrix[0], m1 = matrix[1], m2 = matrix[2], m3 = matrix[3];
  const m4 = matrix[4], m5 = matrix[5], m6 = matrix[6], m7 = matrix[7];
  const m8 = matrix[8], m9 = matrix[9], m10 = matrix[10], m11 = matrix[11];
  const m12 = matrix[12], m13 = matrix[13], m14 = matrix[14], m15 = matrix[15];
  let a = m3 + m0, b = m7 + m4, c = m11 + m8, d = m15 + m12;
  let inverseLength = 1 / Math.sqrt(a * a + b * b + c * c);
  out[0] = a * inverseLength; out[1] = b * inverseLength; out[2] = c * inverseLength; out[3] = d * inverseLength;
  a = m3 - m0; b = m7 - m4; c = m11 - m8; d = m15 - m12;
  inverseLength = 1 / Math.sqrt(a * a + b * b + c * c);
  out[4] = a * inverseLength; out[5] = b * inverseLength; out[6] = c * inverseLength; out[7] = d * inverseLength;
  a = m3 + m1; b = m7 + m5; c = m11 + m9; d = m15 + m13;
  inverseLength = 1 / Math.sqrt(a * a + b * b + c * c);
  out[8] = a * inverseLength; out[9] = b * inverseLength; out[10] = c * inverseLength; out[11] = d * inverseLength;
  a = m3 - m1; b = m7 - m5; c = m11 - m9; d = m15 - m13;
  inverseLength = 1 / Math.sqrt(a * a + b * b + c * c);
  out[12] = a * inverseLength; out[13] = b * inverseLength; out[14] = c * inverseLength; out[15] = d * inverseLength;
  a = m3 + m2; b = m7 + m6; c = m11 + m10; d = m15 + m14;
  inverseLength = 1 / Math.sqrt(a * a + b * b + c * c);
  out[16] = a * inverseLength; out[17] = b * inverseLength; out[18] = c * inverseLength; out[19] = d * inverseLength;
  a = m3 - m2; b = m7 - m6; c = m11 - m10; d = m15 - m14;
  inverseLength = 1 / Math.sqrt(a * a + b * b + c * c);
  out[20] = a * inverseLength; out[21] = b * inverseLength; out[22] = c * inverseLength; out[23] = d * inverseLength;
  return out;
}

/**
 * Returns false only when a sphere is fully outside a normalized frustum plane.
 * @param {ArrayLike<number>} frustum Six normalized planes.
 * @param {number} centerX Sphere center X.
 * @param {number} centerY Sphere center Y.
 * @param {number} centerZ Sphere center Z.
 * @param {number} radius Sphere radius.
 * @returns {boolean} Whether the sphere is not fully outside.
 */
export function testSphere(frustum, centerX, centerY, centerZ, radius) {
  for (let index = 0; index < 24; index += 4) {
    if (frustum[index] * centerX + frustum[index + 1] * centerY
      + frustum[index + 2] * centerZ + frustum[index + 3] < -radius) return false;
  }
  return true;
}

/**
 * Returns false only when an AABB is fully outside a frustum plane.
 * @param {ArrayLike<number>} frustum Six normalized planes.
 * @param {ArrayLike<number>} box AABB in min/max layout.
 * @returns {boolean} Whether the AABB is not fully outside.
 */
export function testAabb(frustum, box) {
  for (let index = 0; index < 24; index += 4) {
    const normalX = frustum[index];
    const normalY = frustum[index + 1];
    const normalZ = frustum[index + 2];
    const x = normalX >= 0 ? box[3] : box[0];
    const y = normalY >= 0 ? box[4] : box[1];
    const z = normalZ >= 0 ? box[5] : box[2];
    if (normalX * x + normalY * y + normalZ * z + frustum[index + 3] < 0) return false;
  }
  return true;
}