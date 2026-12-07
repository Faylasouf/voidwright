/**
 * @fileoverview Euler angle (degrees) <-> unit quaternion conversion utilities.
 * Uses Voidwright's intrinsic XYZ (qz * qy * qx) convention matching `engine/math/quat.js`,
 * handles gimbal lock at ±90° pitch with zero NaNs, and runs in plain Node.
 */

import { fromEuler, normalize } from './quat.js';

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const GIMBAL_LOCK_THRESHOLD = 0.999999;

/**
 * Wraps an angle in degrees cleanly into the half-open interval `(-180, 180]`.
 * Non-finite inputs return `0`.
 *
 * @param {number} deg Angle in degrees.
 * @returns {number} Wrapped angle in `(-180, 180]`.
 */
export function normalizeAngleDeg(deg) {
  if (typeof deg !== 'number' || !Number.isFinite(deg)) return 0;
  let wrapped = (((deg + 180) % 360) + 360) % 360 - 180;
  if (wrapped <= -180) wrapped += 360;
  return wrapped === 0 ? 0 : wrapped;
}

/**
 * Converts Euler angles in degrees `(degX, degY, degZ)` into a normalized unit quaternion
 * `[x, y, z, w]` using Voidwright's `qz * qy * qx` convention (`quat.fromEuler`).
 * Non-finite inputs default to `0` so the result never contains `NaN`.
 *
 * @param {number} degX Rotation around X in degrees.
 * @param {number} degY Rotation around Y in degrees.
 * @param {number} degZ Rotation around Z in degrees.
 * @param {Float32Array | Float64Array | number[]} [out=new Float32Array(4)] Output quaternion `[x, y, z, w]`.
 * @returns {Float32Array | Float64Array | number[]} Normalized unit quaternion `out`.
 */
export function eulerDegToQuat(degX, degY, degZ, out = new Float32Array(4)) {
  const xRad = (typeof degX === 'number' && Number.isFinite(degX) ? degX : 0) * DEG_TO_RAD;
  const yRad = (typeof degY === 'number' && Number.isFinite(degY) ? degY : 0) * DEG_TO_RAD;
  const zRad = (typeof degZ === 'number' && Number.isFinite(degZ) ? degZ : 0) * DEG_TO_RAD;
  fromEuler(out, xRad, yRad, zRad);
  return normalize(out, out);
}

/**
 * Converts a quaternion `[x, y, z, w]` back to Euler angles `[degX, degY, degZ]` in degrees,
 * matching `eulerDegToQuat` (`qz * qy * qx`).
 * Safely normalizes the input quaternion and handles gimbal lock at ±90° pitch with zero NaNs.
 *
 * @param {ArrayLike<number> | null | undefined} q Input quaternion `[x, y, z, w]`.
 * @param {number[] | Float32Array | Float64Array} [out=[0, 0, 0]] Output Euler degrees `[degX, degY, degZ]`.
 * @returns {number[] | Float32Array | Float64Array} `out` with angles in `(-180, 180]`.
 */
export function quatToEulerDeg(q, out = [0, 0, 0]) {
  if (!q || q.length < 4) {
    out[0] = 0;
    out[1] = 0;
    out[2] = 0;
    return out;
  }

  const rawX = Number.isFinite(q[0]) ? q[0] : 0;
  const rawY = Number.isFinite(q[1]) ? q[1] : 0;
  const rawZ = Number.isFinite(q[2]) ? q[2] : 0;
  const rawW = Number.isFinite(q[3]) ? q[3] : 1;

  const mag = Math.sqrt(rawX * rawX + rawY * rawY + rawZ * rawZ + rawW * rawW);
  if (mag === 0 || !Number.isFinite(mag)) {
    out[0] = 0;
    out[1] = 0;
    out[2] = 0;
    return out;
  }

  const invMag = 1 / mag;
  const x = rawX * invMag;
  const y = rawY * invMag;
  const z = rawZ * invMag;
  const w = rawW * invMag;

  // For R = Rz(z) * Ry(y) * Rx(x):
  //   R[2][0] = -sin(y) = 2 * (x*z - w*y)  =>  sin(y) = 2 * (w*y - x*z)
  const sinYRaw = 2 * (w * y - x * z);
  const sinY = sinYRaw > 1 ? 1 : sinYRaw < -1 ? -1 : sinYRaw;

  let xRad;
  let yRad;
  let zRad;

  if (Math.abs(sinY) >= GIMBAL_LOCK_THRESHOLD) {
    // Gimbal lock at y = ±90°: set z = 0 and solve x from R[0][1] and R[1][1].
    yRad = sinY >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    const r01 = 2 * (x * y - w * z);
    const r11 = 1 - 2 * (x * x + z * z);
    xRad = sinY >= 0 ? Math.atan2(r01, r11) : Math.atan2(-r01, r11);
    zRad = 0;
  } else {
    yRad = Math.asin(sinY);
    const sinXCosY = 2 * (w * x + y * z);
    const cosXCosY = 1 - 2 * (x * x + y * y);
    xRad = Math.atan2(sinXCosY, cosXCosY);

    const sinZCosY = 2 * (w * z + x * y);
    const cosZCosY = 1 - 2 * (y * y + z * z);
    zRad = Math.atan2(sinZCosY, cosZCosY);
  }

  out[0] = normalizeAngleDeg(xRad * RAD_TO_DEG);
  out[1] = normalizeAngleDeg(yRad * RAD_TO_DEG);
  out[2] = normalizeAngleDeg(zRad * RAD_TO_DEG);
  return out;
}
