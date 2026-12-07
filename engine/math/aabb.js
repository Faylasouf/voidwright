/**
 * Builds min/max bounds from packed XYZ points; an empty input produces zero bounds.
 * @param {Float32Array|Float64Array} out Six-slot output AABB.
 * @param {ArrayLike<number>} points Packed XYZ point triples.
 * @returns {Float32Array|Float64Array} out.
 */
export function fromPoints(out, points) {
  if (points.length === 0) {
    out[0] = 0; out[1] = 0; out[2] = 0;
    out[3] = 0; out[4] = 0; out[5] = 0;
    return out;
  }
  let minX = points[0], minY = points[1], minZ = points[2];
  let maxX = minX, maxY = minY, maxZ = minZ;
  for (let index = 3; index < points.length; index += 3) {
    const x = points[index];
    const y = points[index + 1];
    const z = points[index + 2];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }
  out[0] = minX; out[1] = minY; out[2] = minZ;
  out[3] = maxX; out[4] = maxY; out[5] = maxZ;
  return out;
}

/**
 * Merges two min/max AABBs.
 * @param {Float32Array|Float64Array} out Six-slot output AABB.
 * @param {ArrayLike<number>} a First AABB.
 * @param {ArrayLike<number>} b Second AABB.
 * @returns {Float32Array|Float64Array} out.
 */
export function merge(out, a, b) {
  const minX = Math.min(a[0], b[0]);
  const minY = Math.min(a[1], b[1]);
  const minZ = Math.min(a[2], b[2]);
  const maxX = Math.max(a[3], b[3]);
  const maxY = Math.max(a[4], b[4]);
  const maxZ = Math.max(a[5], b[5]);
  out[0] = minX; out[1] = minY; out[2] = minZ;
  out[3] = maxX; out[4] = maxY; out[5] = maxZ;
  return out;
}

/**
 * Transforms an AABB by an affine column-major matrix using center/extents.
 * @param {Float32Array|Float64Array} out Six-slot output AABB.
 * @param {ArrayLike<number>} box Source AABB.
 * @param {ArrayLike<number>} matrix Affine column-major 4x4 matrix.
 * @returns {Float32Array|Float64Array} out.
 */
export function transform(out, box, matrix) {
  const minX = box[0], minY = box[1], minZ = box[2];
  const maxX = box[3], maxY = box[4], maxZ = box[5];
  const centerX = (minX + maxX) * 0.5;
  const centerY = (minY + maxY) * 0.5;
  const centerZ = (minZ + maxZ) * 0.5;
  const extentX = (maxX - minX) * 0.5;
  const extentY = (maxY - minY) * 0.5;
  const extentZ = (maxZ - minZ) * 0.5;
  const m0 = matrix[0], m1 = matrix[1], m2 = matrix[2];
  const m4 = matrix[4], m5 = matrix[5], m6 = matrix[6];
  const m8 = matrix[8], m9 = matrix[9], m10 = matrix[10];
  const m12 = matrix[12], m13 = matrix[13], m14 = matrix[14];
  const transformedX = m0 * centerX + m4 * centerY + m8 * centerZ + m12;
  const transformedY = m1 * centerX + m5 * centerY + m9 * centerZ + m13;
  const transformedZ = m2 * centerX + m6 * centerY + m10 * centerZ + m14;
  const transformedExtentX = Math.abs(m0) * extentX + Math.abs(m4) * extentY + Math.abs(m8) * extentZ;
  const transformedExtentY = Math.abs(m1) * extentX + Math.abs(m5) * extentY + Math.abs(m9) * extentZ;
  const transformedExtentZ = Math.abs(m2) * extentX + Math.abs(m6) * extentY + Math.abs(m10) * extentZ;
  out[0] = transformedX - transformedExtentX;
  out[1] = transformedY - transformedExtentY;
  out[2] = transformedZ - transformedExtentZ;
  out[3] = transformedX + transformedExtentX;
  out[4] = transformedY + transformedExtentY;
  out[5] = transformedZ + transformedExtentZ;
  return out;
}

/**
 * Tests whether a point is inside or on the boundary of an AABB.
 * @param {ArrayLike<number>} box AABB.
 * @param {ArrayLike<number>} point Point to test.
 * @returns {boolean} Whether the point is contained.
 */
export function containsPoint(box, point) {
  return point[0] >= box[0] && point[0] <= box[3]
    && point[1] >= box[1] && point[1] <= box[4]
    && point[2] >= box[2] && point[2] <= box[5];
}

/**
 * Tests whether two AABBs overlap or touch.
 * @param {ArrayLike<number>} a First AABB.
 * @param {ArrayLike<number>} b Second AABB.
 * @returns {boolean} Whether the boxes intersect.
 */
export function intersects(a, b) {
  return a[0] <= b[3] && a[3] >= b[0]
    && a[1] <= b[4] && a[4] >= b[1]
    && a[2] <= b[5] && a[5] >= b[2];
}

/**
 * Writes the AABB center and enclosing-sphere radius as [x, y, z, radius].
 * @param {Float32Array|Float64Array} out Four-slot output.
 * @param {ArrayLike<number>} box AABB.
 * @returns {Float32Array|Float64Array} out.
 */
export function centerAndRadius(out, box) {
  const centerX = (box[0] + box[3]) * 0.5;
  const centerY = (box[1] + box[4]) * 0.5;
  const centerZ = (box[2] + box[5]) * 0.5;
  const extentX = (box[3] - box[0]) * 0.5;
  const extentY = (box[4] - box[1]) * 0.5;
  const extentZ = (box[5] - box[2]) * 0.5;
  out[0] = centerX;
  out[1] = centerY;
  out[2] = centerZ;
  out[3] = Math.sqrt(extentX * extentX + extentY * extentY + extentZ * extentZ);
  return out;
}