import { lookAt, multiply, perspective } from '../math/mat4.js';

const PHI_MIN = 0.1;
const PHI_MAX = 3.05;
const DEFAULT_MIN_RADIUS = 3;
const DEFAULT_MAX_RADIUS = 400;
const ORBIT_SENSITIVITY = 0.006;
const PAN_SENSITIVITY = 0.0022;
const DAMPING_OMEGA = 14;

/**
 * Critically damped scalar step with zero allocations.
 * @param {number} current
 * @param {number} target
 * @param {number} velocity
 * @param {number} dtSec
 * @param {Float64Array} outPair Writes [nextValue, nextVelocity]
 */
function dampScalar(current, target, velocity, dtSec, outPair) {
  const omega = DAMPING_OMEGA;
  const x = omega * dtSec;
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const delta = current - target;
  const temp = (velocity + omega * delta) * dtSec;
  outPair[0] = target + (delta + temp) * exp;
  outPair[1] = (velocity - omega * temp) * exp;
}

/**
 * Creates a spherical orbit camera with critically damped smoothing and
 * 64-bit world position + camera-relative view/projection matrices.
 *
 * @param {{
 *   theta?: number,
 *   phi?: number,
 *   radius?: number,
 *   minRadius?: number,
 *   maxRadius?: number,
 *   fovYRad?: number,
 *   near?: number,
 *   far?: number,
 *   target?: [number, number, number],
 * }} [options]
 */
export function createOrbitCamera({
  theta = 0.6,
  phi = 1.25,
  radius = 8,
  minRadius = DEFAULT_MIN_RADIUS,
  maxRadius = DEFAULT_MAX_RADIUS,
  fovYRad = Math.PI / 3,
  near = 0.1,
  far = 2000,
  target = [0, 0, 0],
} = {}) {
  const clampPhi = (value) => (value < PHI_MIN ? PHI_MIN : value > PHI_MAX ? PHI_MAX : value);
  const clampRadius = (value) => (value < minRadius ? minRadius : value > maxRadius ? maxRadius : value);

  let curTheta = theta;
  let curPhi = clampPhi(phi);
  let curRadius = clampRadius(radius);

  let tgtTheta = curTheta;
  let tgtPhi = curPhi;
  let tgtRadius = curRadius;

  let velTheta = 0;
  let velPhi = 0;
  let velRadius = 0;

  const targetPos = new Float64Array([target[0], target[1], target[2]]);
  const desiredTarget = new Float64Array([target[0], target[1], target[2]]);
  const targetVel = new Float64Array(3);
  const position = new Float64Array(3);

  const viewMatrix = new Float32Array(16);
  const projMatrix = new Float32Array(16);
  const viewProjMatrix = new Float32Array(16);

  // Scratch buffers (zero per-frame allocation)
  const dampScratch = new Float64Array(2);
  const relEye = new Float32Array(3);
  const relTarget = new Float32Array(3);
  const upVec = new Float32Array([0, 1, 0]);

  let currentAspect = 1;

  function syncPositionAndMatrices() {
    const sinPhi = Math.sin(curPhi);
    const cosPhi = Math.cos(curPhi);
    const sinTheta = Math.sin(curTheta);
    const cosTheta = Math.cos(curTheta);

    const offsetX = curRadius * sinPhi * sinTheta;
    const offsetY = curRadius * cosPhi;
    const offsetZ = curRadius * sinPhi * cosTheta;

    position[0] = targetPos[0] + offsetX;
    position[1] = targetPos[1] + offsetY;
    position[2] = targetPos[2] + offsetZ;

    // Camera-relative view matrix: eye is at the origin, target is at (targetPos - position)
    relEye[0] = 0;
    relEye[1] = 0;
    relEye[2] = 0;
    relTarget[0] = -offsetX;
    relTarget[1] = -offsetY;
    relTarget[2] = -offsetZ;

    lookAt(viewMatrix, relEye, relTarget, upVec);
    perspective(projMatrix, fovYRad, currentAspect, near, far);
    multiply(viewProjMatrix, projMatrix, viewMatrix);
  }

  /**
   * Applies pointer input deltas to the camera's target spherical coordinates.
   * @param {{ orbitDeltaX: number, orbitDeltaY: number, panDeltaX: number, panDeltaY: number, zoomDelta: number }} inputState
   */
  function applyInput(inputState) {
    if (inputState.orbitDeltaX !== 0 || inputState.orbitDeltaY !== 0) {
      tgtTheta -= inputState.orbitDeltaX * ORBIT_SENSITIVITY;
      tgtPhi = clampPhi(tgtPhi - inputState.orbitDeltaY * ORBIT_SENSITIVITY);
    }

    if (inputState.zoomDelta !== 0) {
      tgtRadius = clampRadius(tgtRadius * Math.exp(inputState.zoomDelta));
    }

    if (inputState.panDeltaX !== 0 || inputState.panDeltaY !== 0) {
      const panScale = curRadius * PAN_SENSITIVITY;
      const rightX = Math.cos(curTheta);
      const rightZ = -Math.sin(curTheta);
      const upX = -Math.cos(curPhi) * Math.sin(curTheta);
      const upY = Math.sin(curPhi);
      const upZ = -Math.cos(curPhi) * Math.cos(curTheta);

      desiredTarget[0] += (-inputState.panDeltaX * rightX + inputState.panDeltaY * upX) * panScale;
      desiredTarget[1] += (inputState.panDeltaY * upY) * panScale;
      desiredTarget[2] += (-inputState.panDeltaX * rightZ + inputState.panDeltaY * upZ) * panScale;
    }
  }

  /**
   * Smoothly transitions (or snaps if immediate=true) the orbit camera view.
   * @param {{ theta?: number, phi?: number, radius?: number, target?: [number, number, number], immediate?: boolean }} view
   */
  function setView({ theta: nextTheta, phi: nextPhi, radius: nextRadius, target: nextTarget, immediate = false } = {}) {
    if (Number.isFinite(nextTheta)) {
      tgtTheta = nextTheta;
      if (immediate) { curTheta = nextTheta; velTheta = 0; }
    }
    if (Number.isFinite(nextPhi)) {
      tgtPhi = clampPhi(nextPhi);
      if (immediate) { curPhi = tgtPhi; velPhi = 0; }
    }
    if (Number.isFinite(nextRadius)) {
      tgtRadius = clampRadius(nextRadius);
      if (immediate) { curRadius = tgtRadius; velRadius = 0; }
    }
    if (Array.isArray(nextTarget) && nextTarget.length === 3 && nextTarget.every(Number.isFinite)) {
      desiredTarget[0] = nextTarget[0];
      desiredTarget[1] = nextTarget[1];
      desiredTarget[2] = nextTarget[2];
      if (immediate) {
        targetPos[0] = nextTarget[0];
        targetPos[1] = nextTarget[1];
        targetPos[2] = nextTarget[2];
        targetVel[0] = 0; targetVel[1] = 0; targetVel[2] = 0;
      }
    }
    if (immediate) syncPositionAndMatrices();
  }

  function getView() {
    return {
      theta: tgtTheta,
      phi: tgtPhi,
      radius: tgtRadius,
      target: [desiredTarget[0], desiredTarget[1], desiredTarget[2]],
    };
  }

  /** @param {number} aspect */
  function setAspect(aspect) {
    if (Number.isFinite(aspect) && aspect > 0) {
      currentAspect = aspect;
      syncPositionAndMatrices();
    }
  }

  /** @param {number} dtSec */
  function update(dtSec) {
    if (dtSec > 0) {
      dampScalar(curTheta, tgtTheta, velTheta, dtSec, dampScratch);
      curTheta = dampScratch[0];
      velTheta = dampScratch[1];

      dampScalar(curPhi, tgtPhi, velPhi, dtSec, dampScratch);
      curPhi = clampPhi(dampScratch[0]);
      velPhi = dampScratch[1];

      dampScalar(curRadius, tgtRadius, velRadius, dtSec, dampScratch);
      curRadius = clampRadius(dampScratch[0]);
      velRadius = dampScratch[1];

      for (let i = 0; i < 3; i += 1) {
        dampScalar(targetPos[i], desiredTarget[i], targetVel[i], dtSec, dampScratch);
        targetPos[i] = dampScratch[0];
        targetVel[i] = dampScratch[1];
      }
    }
    syncPositionAndMatrices();
  }

  syncPositionAndMatrices();

  return {
    position,
    target: targetPos,
    viewMatrix,
    projMatrix,
    viewProjMatrix,
    applyInput,
    setView,
    getView,
    setAspect,
    update,
    get theta() { return curTheta; },
    get phi() { return curPhi; },
    get radius() { return curRadius; },
  };
}
