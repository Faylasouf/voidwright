/**
 * Pure-math interactive gizmo drag solver for move, rotate, and scale operations.
 */

export const MIN_SCALE_FLOOR = 0.05;
export const DEFAULT_MAX_MAGNITUDE = 1e6;

function cleanZero(v) { return Object.is(v, -0) ? 0 : v; }

function clampFinite(value, min, max, fallback = 0) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return cleanZero(Math.min(max, Math.max(min, fallback)));
  return cleanZero(Math.min(max, Math.max(min, value)));
}

function snapScalar(value, snapStep = 0) {
  if (typeof snapStep !== 'number' || !Number.isFinite(snapStep) || snapStep <= 0) return cleanZero(value);
  return cleanZero(Math.round(value / snapStep) * snapStep);
}

function resolveAxisVector(axis) {
  if (axis === 'x' || axis === 'X') return [1, 0, 0];
  if (axis === 'y' || axis === 'Y') return [0, 1, 0];
  if (axis === 'z' || axis === 'Z') return [0, 0, 1];
  if (Array.isArray(axis) && axis.length === 3 && axis.every(Number.isFinite)) {
    const len = Math.hypot(axis[0], axis[1], axis[2]);
    if (len > 1e-12) return [cleanZero(axis[0] / len), cleanZero(axis[1] / len), cleanZero(axis[2] / len)];
  }
  return [0, 0, 0];
}

function sanitizeVec3(vec, min, max, fallback) {
  const src = Array.isArray(vec) && vec.length === 3 ? vec : [fallback, fallback, fallback];
  return [clampFinite(src[0], min, max, fallback), clampFinite(src[1], min, max, fallback), clampFinite(src[2], min, max, fallback)];
}

export function solveAxisMoveDelta({ startPosition = [0, 0, 0], axis, dragDistance, snapStep = 0, maxMagnitude = DEFAULT_MAX_MAGNITUDE }) {
  const limit = clampFinite(Math.abs(maxMagnitude), 1, DEFAULT_MAX_MAGNITUDE * 1e3, DEFAULT_MAX_MAGNITUDE);
  const base = sanitizeVec3(startPosition, -limit, limit, 0);
  const dir = resolveAxisVector(axis);
  const snappedDistance = clampFinite(snapScalar(clampFinite(dragDistance, -limit, limit, 0), snapStep), -limit, limit, 0);
  const position = [
    clampFinite(base[0] + dir[0] * snappedDistance, -limit, limit, base[0]),
    clampFinite(base[1] + dir[1] * snappedDistance, -limit, limit, base[1]),
    clampFinite(base[2] + dir[2] * snappedDistance, -limit, limit, base[2]),
  ];
  return { delta: [cleanZero(position[0] - base[0]), cleanZero(position[1] - base[1]), cleanZero(position[2] - base[2])], position, snappedDistance };
}

export function solveAxisRotateDelta({ startRotation = [0, 0, 0], axis, dragAngle, snapStep = 0, maxMagnitude = DEFAULT_MAX_MAGNITUDE }) {
  const limit = clampFinite(Math.abs(maxMagnitude), 1, DEFAULT_MAX_MAGNITUDE * 1e3, DEFAULT_MAX_MAGNITUDE);
  const base = sanitizeVec3(startRotation, -limit, limit, 0);
  const dir = resolveAxisVector(axis);
  const snappedAngle = clampFinite(snapScalar(clampFinite(dragAngle, -limit, limit, 0), snapStep), -limit, limit, 0);
  const rotation = [
    clampFinite(base[0] + dir[0] * snappedAngle, -limit, limit, base[0]),
    clampFinite(base[1] + dir[1] * snappedAngle, -limit, limit, base[1]),
    clampFinite(base[2] + dir[2] * snappedAngle, -limit, limit, base[2]),
  ];
  return { delta: [cleanZero(rotation[0] - base[0]), cleanZero(rotation[1] - base[1]), cleanZero(rotation[2] - base[2])], rotation, snappedAngle };
}

export function solveAxisScaleDelta({ startScale = [1, 1, 1], axis, dragDelta, snapStep = 0, minScale = MIN_SCALE_FLOOR, maxScale = DEFAULT_MAX_MAGNITUDE }) {
  const floor = Math.max(MIN_SCALE_FLOOR, clampFinite(minScale, MIN_SCALE_FLOOR, DEFAULT_MAX_MAGNITUDE, MIN_SCALE_FLOOR));
  const ceiling = Math.max(floor, clampFinite(maxScale, floor, DEFAULT_MAX_MAGNITUDE * 1e3, DEFAULT_MAX_MAGNITUDE));
  const base = sanitizeVec3(startScale, floor, ceiling, 1);
  const weights = axis === 'uniform' ? [1, 1, 1] : resolveAxisVector(axis);
  const snappedDelta = snapScalar(clampFinite(dragDelta, -ceiling, ceiling, 0), snapStep);

  let clamped = false;
  const scale = [0, 0, 0];
  for (let i = 0; i < 3; i += 1) {
    const candidate = base[i] + weights[i] * snappedDelta;
    const bounded = clampFinite(candidate, floor, ceiling, base[i]);
    if (bounded !== cleanZero(candidate)) clamped = true;
    scale[i] = bounded;
  }
  return { delta: [cleanZero(scale[0] - base[0]), cleanZero(scale[1] - base[1]), cleanZero(scale[2] - base[2])], scale, clamped };
}
