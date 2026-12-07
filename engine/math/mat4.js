/** @param {Float32Array|Float64Array} out Output 4x4 matrix. @returns {Float32Array|Float64Array} out. */
export function identity(out) {
  out[0] = 1; out[1] = 0; out[2] = 0; out[3] = 0;
  out[4] = 0; out[5] = 1; out[6] = 0; out[7] = 0;
  out[8] = 0; out[9] = 0; out[10] = 1; out[11] = 0;
  out[12] = 0; out[13] = 0; out[14] = 0; out[15] = 1;
  return out;
}

/** @param {Float32Array|Float64Array} out Output matrix. @param {ArrayLike<number>} a Source matrix. @returns {Float32Array|Float64Array} out. */
export function copy(out, a) {
  for (let index = 0; index < 16; index += 1) out[index] = a[index];
  return out;
}

/**
 * Multiplies column-major matrices as out = a * b.
 * @param {Float32Array|Float64Array} out Output matrix.
 * @param {ArrayLike<number>} a Left matrix.
 * @param {ArrayLike<number>} b Right matrix.
 * @returns {Float32Array|Float64Array} out.
 */
export function multiply(out, a, b) {
  const a0 = a[0], a1 = a[1], a2 = a[2], a3 = a[3];
  const a4 = a[4], a5 = a[5], a6 = a[6], a7 = a[7];
  const a8 = a[8], a9 = a[9], a10 = a[10], a11 = a[11];
  const a12 = a[12], a13 = a[13], a14 = a[14], a15 = a[15];
  const b0 = b[0], b1 = b[1], b2 = b[2], b3 = b[3];
  const b4 = b[4], b5 = b[5], b6 = b[6], b7 = b[7];
  const b8 = b[8], b9 = b[9], b10 = b[10], b11 = b[11];
  const b12 = b[12], b13 = b[13], b14 = b[14], b15 = b[15];
  out[0] = a0 * b0 + a4 * b1 + a8 * b2 + a12 * b3;
  out[1] = a1 * b0 + a5 * b1 + a9 * b2 + a13 * b3;
  out[2] = a2 * b0 + a6 * b1 + a10 * b2 + a14 * b3;
  out[3] = a3 * b0 + a7 * b1 + a11 * b2 + a15 * b3;
  out[4] = a0 * b4 + a4 * b5 + a8 * b6 + a12 * b7;
  out[5] = a1 * b4 + a5 * b5 + a9 * b6 + a13 * b7;
  out[6] = a2 * b4 + a6 * b5 + a10 * b6 + a14 * b7;
  out[7] = a3 * b4 + a7 * b5 + a11 * b6 + a15 * b7;
  out[8] = a0 * b8 + a4 * b9 + a8 * b10 + a12 * b11;
  out[9] = a1 * b8 + a5 * b9 + a9 * b10 + a13 * b11;
  out[10] = a2 * b8 + a6 * b9 + a10 * b10 + a14 * b11;
  out[11] = a3 * b8 + a7 * b9 + a11 * b10 + a15 * b11;
  out[12] = a0 * b12 + a4 * b13 + a8 * b14 + a12 * b15;
  out[13] = a1 * b12 + a5 * b13 + a9 * b14 + a13 * b15;
  out[14] = a2 * b12 + a6 * b13 + a10 * b14 + a14 * b15;
  out[15] = a3 * b12 + a7 * b13 + a11 * b14 + a15 * b15;
  return out;
}

/**
 * Inverts a column-major matrix, returning null when its determinant is zero.
 * @param {Float32Array|Float64Array} out Output matrix.
 * @param {ArrayLike<number>} a Source matrix.
 * @returns {Float32Array|Float64Array|null} out, or null if singular.
 */
export function invert(out, a) {
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
  const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
  const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
  const b00 = a00 * a11 - a01 * a10;
  const b01 = a00 * a12 - a02 * a10;
  const b02 = a00 * a13 - a03 * a10;
  const b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11;
  const b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30;
  const b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30;
  const b09 = a21 * a32 - a22 * a31;
  const b10 = a21 * a33 - a23 * a31;
  const b11 = a22 * a33 - a23 * a32;
  const determinant = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (determinant === 0) return null;
  const inverseDeterminant = 1 / determinant;
  out[0] = (a11 * b11 - a12 * b10 + a13 * b09) * inverseDeterminant;
  out[1] = (a02 * b10 - a01 * b11 - a03 * b09) * inverseDeterminant;
  out[2] = (a31 * b05 - a32 * b04 + a33 * b03) * inverseDeterminant;
  out[3] = (a22 * b04 - a21 * b05 - a23 * b03) * inverseDeterminant;
  out[4] = (a12 * b08 - a10 * b11 - a13 * b07) * inverseDeterminant;
  out[5] = (a00 * b11 - a02 * b08 + a03 * b07) * inverseDeterminant;
  out[6] = (a32 * b02 - a30 * b05 - a33 * b01) * inverseDeterminant;
  out[7] = (a20 * b05 - a22 * b02 + a23 * b01) * inverseDeterminant;
  out[8] = (a10 * b10 - a11 * b08 + a13 * b06) * inverseDeterminant;
  out[9] = (a01 * b08 - a00 * b10 - a03 * b06) * inverseDeterminant;
  out[10] = (a30 * b04 - a31 * b02 + a33 * b00) * inverseDeterminant;
  out[11] = (a21 * b02 - a20 * b04 - a23 * b00) * inverseDeterminant;
  out[12] = (a11 * b07 - a10 * b09 - a12 * b06) * inverseDeterminant;
  out[13] = (a00 * b09 - a01 * b07 + a02 * b06) * inverseDeterminant;
  out[14] = (a31 * b01 - a30 * b03 - a32 * b00) * inverseDeterminant;
  out[15] = (a20 * b03 - a21 * b01 + a22 * b00) * inverseDeterminant;
  return out;
}

/** @param {Float32Array|Float64Array} out Output matrix. @param {ArrayLike<number>} a Source matrix. @returns {Float32Array|Float64Array} out. */
export function transpose(out, a) {
  const a0 = a[0], a1 = a[1], a2 = a[2], a3 = a[3];
  const a4 = a[4], a5 = a[5], a6 = a[6], a7 = a[7];
  const a8 = a[8], a9 = a[9], a10 = a[10], a11 = a[11];
  const a12 = a[12], a13 = a[13], a14 = a[14], a15 = a[15];
  out[0] = a0; out[1] = a4; out[2] = a8; out[3] = a12;
  out[4] = a1; out[5] = a5; out[6] = a9; out[7] = a13;
  out[8] = a2; out[9] = a6; out[10] = a10; out[11] = a14;
  out[12] = a3; out[13] = a7; out[14] = a11; out[15] = a15;
  return out;
}

/**
 * Creates a right-handed WebGL perspective projection with clip-space depth -1..1.
 * @param {Float32Array|Float64Array} out Output matrix.
 * @param {number} fovYRad Vertical field of view in radians.
 * @param {number} aspect Viewport width divided by height.
 * @param {number} near Positive near clip distance.
 * @param {number} far Far clip distance greater than near.
 * @returns {Float32Array|Float64Array} out.
 */
export function perspective(out, fovYRad, aspect, near, far) {
  const focal = 1 / Math.tan(fovYRad * 0.5);
  const depth = 1 / (near - far);
  out[0] = focal / aspect; out[1] = 0; out[2] = 0; out[3] = 0;
  out[4] = 0; out[5] = focal; out[6] = 0; out[7] = 0;
  out[8] = 0; out[9] = 0; out[10] = (far + near) * depth; out[11] = -1;
  out[12] = 0; out[13] = 0; out[14] = 2 * far * near * depth; out[15] = 0;
  return out;
}

/**
 * Creates a right-handed view matrix; degenerate directions use deterministic fallback axes.
 * @param {Float32Array|Float64Array} out Output matrix.
 * @param {ArrayLike<number>} eye Camera position.
 * @param {ArrayLike<number>} target Camera target.
 * @param {ArrayLike<number>} up Approximate up direction.
 * @returns {Float32Array|Float64Array} out.
 */
export function lookAt(out, eye, target, up) {
  const eyeX = eye[0], eyeY = eye[1], eyeZ = eye[2];
  let z0 = eyeX - target[0];
  let z1 = eyeY - target[1];
  let z2 = eyeZ - target[2];
  let zLength = Math.sqrt(z0 * z0 + z1 * z1 + z2 * z2);
  if (zLength === 0) {
    z0 = 0; z1 = 0; z2 = 1;
  } else {
    zLength = 1 / zLength;
    z0 *= zLength; z1 *= zLength; z2 *= zLength;
  }

  let x0 = up[1] * z2 - up[2] * z1;
  let x1 = up[2] * z0 - up[0] * z2;
  let x2 = up[0] * z1 - up[1] * z0;
  let xLength = Math.sqrt(x0 * x0 + x1 * x1 + x2 * x2);
  if (xLength === 0) {
    let fallbackX;
    let fallbackY;
    let fallbackZ;
    if (Math.abs(z0) < 0.9) {
      fallbackX = 1; fallbackY = 0; fallbackZ = 0;
    } else {
      fallbackX = 0; fallbackY = 1; fallbackZ = 0;
    }
    x0 = fallbackY * z2 - fallbackZ * z1;
    x1 = fallbackZ * z0 - fallbackX * z2;
    x2 = fallbackX * z1 - fallbackY * z0;
    xLength = Math.sqrt(x0 * x0 + x1 * x1 + x2 * x2);
  }
  xLength = 1 / xLength;
  x0 *= xLength; x1 *= xLength; x2 *= xLength;
  const y0 = z1 * x2 - z2 * x1;
  const y1 = z2 * x0 - z0 * x2;
  const y2 = z0 * x1 - z1 * x0;
  out[0] = x0; out[1] = y0; out[2] = z0; out[3] = 0;
  out[4] = x1; out[5] = y1; out[6] = z1; out[7] = 0;
  out[8] = x2; out[9] = y2; out[10] = z2; out[11] = 0;
  out[12] = -(x0 * eyeX + x1 * eyeY + x2 * eyeZ);
  out[13] = -(y0 * eyeX + y1 * eyeY + y2 * eyeZ);
  out[14] = -(z0 * eyeX + z1 * eyeY + z2 * eyeZ);
  out[15] = 1;
  return out;
}

/**
 * Composes translation * rotation * scale using a unit quaternion.
 * @param {Float32Array|Float64Array} out Output matrix.
 * @param {ArrayLike<number>} position Translation vector.
 * @param {ArrayLike<number>} rotation Unit quaternion [x, y, z, w].
 * @param {ArrayLike<number>} scale Scale vector.
 * @returns {Float32Array|Float64Array} out.
 */
export function compose(out, position, rotation, scale) {
  const px = position[0], py = position[1], pz = position[2];
  const sx = scale[0], sy = scale[1], sz = scale[2];
  const x = rotation[0], y = rotation[1], z = rotation[2], w = rotation[3];
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2;
  const yy = y * y2, yz = y * z2, zz = z * z2;
  const wx = w * x2, wy = w * y2, wz = w * z2;
  out[0] = (1 - (yy + zz)) * sx;
  out[1] = (xy + wz) * sx;
  out[2] = (xz - wy) * sx;
  out[3] = 0;
  out[4] = (xy - wz) * sy;
  out[5] = (1 - (xx + zz)) * sy;
  out[6] = (yz + wx) * sy;
  out[7] = 0;
  out[8] = (xz + wy) * sz;
  out[9] = (yz - wx) * sz;
  out[10] = (1 - (xx + yy)) * sz;
  out[11] = 0;
  out[12] = px; out[13] = py; out[14] = pz; out[15] = 1;
  return out;
}

/**
 * Post-multiplies a matrix by a translation.
 * @param {Float32Array|Float64Array} out Output matrix.
 * @param {ArrayLike<number>} a Source matrix.
 * @param {ArrayLike<number>} translation Translation vector.
 * @returns {Float32Array|Float64Array} out.
 */
export function translate(out, a, translation) {
  const x = translation[0], y = translation[1], z = translation[2];
  out[0] = a[0]; out[1] = a[1]; out[2] = a[2]; out[3] = a[3];
  out[4] = a[4]; out[5] = a[5]; out[6] = a[6]; out[7] = a[7];
  out[8] = a[8]; out[9] = a[9]; out[10] = a[10]; out[11] = a[11];
  out[12] = a[0] * x + a[4] * y + a[8] * z + a[12];
  out[13] = a[1] * x + a[5] * y + a[9] * z + a[13];
  out[14] = a[2] * x + a[6] * y + a[10] * z + a[14];
  out[15] = a[3] * x + a[7] * y + a[11] * z + a[15];
  return out;
}

/**
 * Post-multiplies a matrix by a scale.
 * @param {Float32Array|Float64Array} out Output matrix.
 * @param {ArrayLike<number>} a Source matrix.
 * @param {ArrayLike<number>} factors Scale vector.
 * @returns {Float32Array|Float64Array} out.
 */
export function scale(out, a, factors) {
  const x = factors[0], y = factors[1], z = factors[2];
  out[0] = a[0] * x; out[1] = a[1] * x; out[2] = a[2] * x; out[3] = a[3] * x;
  out[4] = a[4] * y; out[5] = a[5] * y; out[6] = a[6] * y; out[7] = a[7] * y;
  out[8] = a[8] * z; out[9] = a[9] * z; out[10] = a[10] * z; out[11] = a[11] * z;
  out[12] = a[12]; out[13] = a[13]; out[14] = a[14]; out[15] = a[15];
  return out;
}

/**
 * Creates a column-major rotation matrix from a unit quaternion.
 * @param {Float32Array|Float64Array} out Output matrix.
 * @param {ArrayLike<number>} rotation Unit quaternion [x, y, z, w].
 * @returns {Float32Array|Float64Array} out.
 */
export function fromQuat(out, rotation) {
  const x = rotation[0], y = rotation[1], z = rotation[2], w = rotation[3];
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2;
  const yy = y * y2, yz = y * z2, zz = z * z2;
  const wx = w * x2, wy = w * y2, wz = w * z2;
  out[0] = 1 - (yy + zz); out[1] = xy + wz; out[2] = xz - wy; out[3] = 0;
  out[4] = xy - wz; out[5] = 1 - (xx + zz); out[6] = yz + wx; out[7] = 0;
  out[8] = xz + wy; out[9] = yz - wx; out[10] = 1 - (xx + yy); out[11] = 0;
  out[12] = 0; out[13] = 0; out[14] = 0; out[15] = 1;
  return out;
}