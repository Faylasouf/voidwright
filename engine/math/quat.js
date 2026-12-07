/**
 * Writes the identity quaternion.
 * @param {Float32Array|Float64Array} out Output quaternion [x, y, z, w].
 * @returns {Float32Array|Float64Array} out.
 */
export function identity(out) {
  out[0] = 0;
  out[1] = 0;
  out[2] = 0;
  out[3] = 1;
  return out;
}

/**
 * Creates a quaternion from an axis and angle in radians; the axis is normalized internally.
 * @param {Float32Array|Float64Array} out Output quaternion.
 * @param {ArrayLike<number>} axis Rotation axis.
 * @param {number} angleRad Rotation angle in radians.
 * @returns {Float32Array|Float64Array} out.
 */
export function fromAxisAngle(out, axis, angleRad) {
  const axisX = axis[0];
  const axisY = axis[1];
  const axisZ = axis[2];
  const axisLength = Math.sqrt(axisX * axisX + axisY * axisY + axisZ * axisZ);
  if (axisLength === 0) {
    out[0] = 0;
    out[1] = 0;
    out[2] = 0;
    out[3] = 1;
    return out;
  }
  const halfAngle = angleRad * 0.5;
  const scale = Math.sin(halfAngle) / axisLength;
  out[0] = axisX * scale;
  out[1] = axisY * scale;
  out[2] = axisZ * scale;
  out[3] = Math.cos(halfAngle);
  return out;
}

/**
 * Creates an intrinsic XYZ Euler rotation (qz * qy * qx), in radians.
 * @param {Float32Array|Float64Array} out Output quaternion.
 * @param {number} xRad Rotation around X in radians.
 * @param {number} yRad Rotation around Y in radians.
 * @param {number} zRad Rotation around Z in radians.
 * @returns {Float32Array|Float64Array} out.
 */
export function fromEuler(out, xRad, yRad, zRad) {
  const halfX = xRad * 0.5;
  const halfY = yRad * 0.5;
  const halfZ = zRad * 0.5;
  const sinX = Math.sin(halfX);
  const cosX = Math.cos(halfX);
  const sinY = Math.sin(halfY);
  const cosY = Math.cos(halfY);
  const sinZ = Math.sin(halfZ);
  const cosZ = Math.cos(halfZ);
  out[0] = cosZ * cosY * sinX - sinZ * sinY * cosX;
  out[1] = cosZ * sinY * cosX + sinZ * cosY * sinX;
  out[2] = sinZ * cosY * cosX - cosZ * sinY * sinX;
  out[3] = cosZ * cosY * cosX + sinZ * sinY * sinX;
  return out;
}

/** @param {Float32Array|Float64Array} out Output quaternion. @param {ArrayLike<number>} a First quaternion. @param {ArrayLike<number>} b Second quaternion. @returns {Float32Array|Float64Array} out. */
export function multiply(out, a, b) {
  const ax = a[0];
  const ay = a[1];
  const az = a[2];
  const aw = a[3];
  const bx = b[0];
  const by = b[1];
  const bz = b[2];
  const bw = b[3];
  out[0] = ax * bw + aw * bx + ay * bz - az * by;
  out[1] = ay * bw + aw * by + az * bx - ax * bz;
  out[2] = az * bw + aw * bz + ax * by - ay * bx;
  out[3] = aw * bw - ax * bx - ay * by - az * bz;
  return out;
}

/** @param {Float32Array|Float64Array} out Output quaternion. @param {ArrayLike<number>} a Source quaternion. @returns {Float32Array|Float64Array} out. */
export function normalize(out, a) {
  const x = a[0];
  const y = a[1];
  const z = a[2];
  const w = a[3];
  const magnitude = Math.sqrt(x * x + y * y + z * z + w * w);
  if (magnitude === 0) {
    out[0] = 0;
    out[1] = 0;
    out[2] = 0;
    out[3] = 1;
    return out;
  }
  const inverseMagnitude = 1 / magnitude;
  out[0] = x * inverseMagnitude;
  out[1] = y * inverseMagnitude;
  out[2] = z * inverseMagnitude;
  out[3] = w * inverseMagnitude;
  return out;
}

/** @param {Float32Array|Float64Array} out Output quaternion. @param {ArrayLike<number>} a Start quaternion. @param {ArrayLike<number>} b End quaternion. @param {number} amount Interpolation amount. @returns {Float32Array|Float64Array} out. */
export function slerp(out, a, b, amount) {
  const ax = a[0];
  const ay = a[1];
  const az = a[2];
  const aw = a[3];
  let bx = b[0];
  let by = b[1];
  let bz = b[2];
  let bw = b[3];
  let cosine = ax * bx + ay * by + az * bz + aw * bw;
  if (cosine < 0) {
    cosine = -cosine;
    bx = -bx;
    by = -by;
    bz = -bz;
    bw = -bw;
  }
  if (cosine > 1) cosine = 1;

  let weightA;
  let weightB;
  if (cosine > 0.9995) {
    weightA = 1 - amount;
    weightB = amount;
  } else {
    const angle = Math.acos(cosine);
    const sine = Math.sin(angle);
    weightA = Math.sin((1 - amount) * angle) / sine;
    weightB = Math.sin(amount * angle) / sine;
  }
  out[0] = ax * weightA + bx * weightB;
  out[1] = ay * weightA + by * weightB;
  out[2] = az * weightA + bz * weightB;
  out[3] = aw * weightA + bw * weightB;
  return normalize(out, out);
}

/** @param {Float32Array|Float64Array} out Output vector. @param {ArrayLike<number>} rotation Unit quaternion. @param {ArrayLike<number>} vector Input vector. @returns {Float32Array|Float64Array} out. */
export function rotateVec3(out, rotation, vector) {
  const qx = rotation[0];
  const qy = rotation[1];
  const qz = rotation[2];
  const qw = rotation[3];
  const vx = vector[0];
  const vy = vector[1];
  const vz = vector[2];
  const tx = 2 * (qy * vz - qz * vy);
  const ty = 2 * (qz * vx - qx * vz);
  const tz = 2 * (qx * vy - qy * vx);
  out[0] = vx + qw * tx + qy * tz - qz * ty;
  out[1] = vy + qw * ty + qz * tx - qx * tz;
  out[2] = vz + qw * tz + qx * ty - qy * tx;
  return out;
}

/** @param {Float32Array|Float64Array} out Output column-major 4x4 matrix. @param {ArrayLike<number>} rotation Unit quaternion. @returns {Float32Array|Float64Array} out. */
export function toMat4(out, rotation) {
  const x = rotation[0];
  const y = rotation[1];
  const z = rotation[2];
  const w = rotation[3];
  const x2 = x + x;
  const y2 = y + y;
  const z2 = z + z;
  const xx = x * x2;
  const xy = x * y2;
  const xz = x * z2;
  const yy = y * y2;
  const yz = y * z2;
  const zz = z * z2;
  const wx = w * x2;
  const wy = w * y2;
  const wz = w * z2;
  out[0] = 1 - (yy + zz);
  out[1] = xy + wz;
  out[2] = xz - wy;
  out[3] = 0;
  out[4] = xy - wz;
  out[5] = 1 - (xx + zz);
  out[6] = yz + wx;
  out[7] = 0;
  out[8] = xz + wy;
  out[9] = yz - wx;
  out[10] = 1 - (xx + yy);
  out[11] = 0;
  out[12] = 0;
  out[13] = 0;
  out[14] = 0;
  out[15] = 1;
  return out;
}