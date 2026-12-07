/**
 * Writes three components to out.
 * @param {Float32Array|Float64Array} out Output vector.
 * @param {number} x X component.
 * @param {number} y Y component.
 * @param {number} z Z component.
 * @returns {Float32Array|Float64Array} out.
 */
export function set(out, x, y, z) {
  out[0] = x;
  out[1] = y;
  out[2] = z;
  return out;
}

/** @param {Float32Array|Float64Array} out Output vector. @param {ArrayLike<number>} a Source vector. @returns {Float32Array|Float64Array} out. */
export function copy(out, a) {
  out[0] = a[0];
  out[1] = a[1];
  out[2] = a[2];
  return out;
}

/** @param {Float32Array|Float64Array} out Output vector. @param {ArrayLike<number>} a First vector. @param {ArrayLike<number>} b Second vector. @returns {Float32Array|Float64Array} out. */
export function add(out, a, b) {
  const ax = a[0];
  const ay = a[1];
  const az = a[2];
  out[0] = ax + b[0];
  out[1] = ay + b[1];
  out[2] = az + b[2];
  return out;
}

/** @param {Float32Array|Float64Array} out Output vector. @param {ArrayLike<number>} a First vector. @param {ArrayLike<number>} b Second vector. @returns {Float32Array|Float64Array} out. */
export function sub(out, a, b) {
  const ax = a[0];
  const ay = a[1];
  const az = a[2];
  out[0] = ax - b[0];
  out[1] = ay - b[1];
  out[2] = az - b[2];
  return out;
}

/** @param {Float32Array|Float64Array} out Output vector. @param {ArrayLike<number>} a Source vector. @param {number} scalar Scale factor. @returns {Float32Array|Float64Array} out. */
export function scale(out, a, scalar) {
  const x = a[0];
  const y = a[1];
  const z = a[2];
  out[0] = x * scalar;
  out[1] = y * scalar;
  out[2] = z * scalar;
  return out;
}

/** @param {Float32Array|Float64Array} out Output vector. @param {ArrayLike<number>} a Base vector. @param {ArrayLike<number>} b Added vector. @param {number} scalar Scale applied to b. @returns {Float32Array|Float64Array} out. */
export function scaleAndAdd(out, a, b, scalar) {
  const ax = a[0];
  const ay = a[1];
  const az = a[2];
  out[0] = ax + b[0] * scalar;
  out[1] = ay + b[1] * scalar;
  out[2] = az + b[2] * scalar;
  return out;
}

/** @param {ArrayLike<number>} a First vector. @param {ArrayLike<number>} b Second vector. @returns {number} Dot product. */
export function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

/** @param {Float32Array|Float64Array} out Output vector. @param {ArrayLike<number>} a First vector. @param {ArrayLike<number>} b Second vector. @returns {Float32Array|Float64Array} out. */
export function cross(out, a, b) {
  const ax = a[0];
  const ay = a[1];
  const az = a[2];
  const bx = b[0];
  const by = b[1];
  const bz = b[2];
  out[0] = ay * bz - az * by;
  out[1] = az * bx - ax * bz;
  out[2] = ax * by - ay * bx;
  return out;
}

/** @param {ArrayLike<number>} a Vector. @returns {number} Euclidean length. */
export function length(a) {
  return Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
}

/** @param {ArrayLike<number>} a First vector. @param {ArrayLike<number>} b Second vector. @returns {number} Euclidean distance. */
export function distance(a, b) {
  const x = a[0] - b[0];
  const y = a[1] - b[1];
  const z = a[2] - b[2];
  return Math.sqrt(x * x + y * y + z * z);
}

/** @param {Float32Array|Float64Array} out Output vector. @param {ArrayLike<number>} a Source vector. @returns {Float32Array|Float64Array} out. */
export function normalize(out, a) {
  const x = a[0];
  const y = a[1];
  const z = a[2];
  const magnitude = Math.sqrt(x * x + y * y + z * z);
  if (magnitude === 0) {
    out[0] = 0;
    out[1] = 0;
    out[2] = 0;
    return out;
  }
  const inverseMagnitude = 1 / magnitude;
  out[0] = x * inverseMagnitude;
  out[1] = y * inverseMagnitude;
  out[2] = z * inverseMagnitude;
  return out;
}

/** @param {Float32Array|Float64Array} out Output vector. @param {ArrayLike<number>} a Start vector. @param {ArrayLike<number>} b End vector. @param {number} amount Interpolation amount. @returns {Float32Array|Float64Array} out. */
export function lerp(out, a, b, amount) {
  const ax = a[0];
  const ay = a[1];
  const az = a[2];
  out[0] = ax + (b[0] - ax) * amount;
  out[1] = ay + (b[1] - ay) * amount;
  out[2] = az + (b[2] - az) * amount;
  return out;
}

/** @param {Float32Array|Float64Array} out Output point. @param {ArrayLike<number>} a Source point. @param {ArrayLike<number>} matrix Column-major 4x4 matrix. @returns {Float32Array|Float64Array} out. */
export function transformMat4(out, a, matrix) {
  const x = a[0];
  const y = a[1];
  const z = a[2];
  const w = matrix[3] * x + matrix[7] * y + matrix[11] * z + matrix[15];
  const inverseW = w === 0 ? 1 : 1 / w;
  out[0] = (matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12]) * inverseW;
  out[1] = (matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13]) * inverseW;
  out[2] = (matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14]) * inverseW;
  return out;
}