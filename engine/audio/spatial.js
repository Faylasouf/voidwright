/**
 * @fileoverview Pure zero-allocation 3D distance attenuation and stereo panning math.
 */

const EPSILON = 1e-6;

/**
 * Computes 3D inverse-clamped distance attenuation gain and stereo pan [-1, 1],
 * writing `[gain, pan]` into `outPair` with zero allocations.
 */
export function computeSpatialGainPan(
  outPair,
  listenerX, listenerY, listenerZ,
  rightX, rightZ,
  srcX, srcY, srcZ,
  refDist = 1,
  maxDist = 100
) {
  const dx = srcX - listenerX;
  const dy = srcY - listenerY;
  const dz = srcZ - listenerZ;
  const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);

  const safeRef = refDist > EPSILON ? refDist : EPSILON;
  const safeMax = maxDist >= safeRef ? maxDist : safeRef;
  const clampedDist = dist < safeRef ? safeRef : dist > safeMax ? safeMax : dist;
  const gain = safeRef / clampedDist;

  let pan = 0;
  if (dist > EPSILON) {
    const rightLenSq = rightX * rightX + rightZ * rightZ;
    if (rightLenSq > EPSILON * EPSILON) {
      const dot = (dx * rightX + dz * rightZ) / (dist * Math.sqrt(rightLenSq));
      pan = dot < -1 ? -1 : dot > 1 ? 1 : dot;
    }
  }

  outPair[0] = gain;
  outPair[1] = pan;
  return outPair;
}
