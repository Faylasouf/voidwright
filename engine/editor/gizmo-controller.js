import { pickGizmoAxis } from '../gfx/gizmos.js';
import { fromEuler, rotateVec3 } from '../math/quat.js';
import { rayFromNdc } from '../scene/picking.js';
import { solveAxisMoveDelta, solveAxisRotateDelta, solveAxisScaleDelta } from './gizmo-drag.js';

/**
 * Computes a normalized camera-relative screen ray from NDC coordinates (-1..1).
 * Thin alias over `rayFromNdc` from `engine/scene/picking.js`.
 * @param {Float32Array} outDir 3-element output vector.
 * @param {Float32Array} invViewProj Inverse view-projection matrix.
 * @param {number} ndcX [-1, 1] left-to-right.
 * @param {number} ndcY [-1, 1] bottom-to-top.
 * @returns {Float32Array}
 */
export function screenRayFromNdc(outDir, invViewProj, ndcX, ndcY) {
  return rayFromNdc(outDir, invViewProj, ndcX, ndcY);
}

/**
 * Normalizes an axis identifier to 'x' | 'y' | 'z' | null.
 * @param {unknown} axis
 * @returns {'x' | 'y' | 'z' | null}
 */
function normalizeAxis(axis) {
  if (axis === 'x' || axis === 'X') return 'x';
  if (axis === 'y' || axis === 'Y') return 'y';
  if (axis === 'z' || axis === 'Z') return 'z';
  return null;
}

/**
 * Normalizes a transform mode to 'move' | 'rotate' | 'scale'.
 * @param {unknown} mode
 * @returns {'move' | 'rotate' | 'scale'}
 */
function normalizeMode(mode) {
  if (mode === 'rotate' || mode === 'scale') return mode;
  return 'move';
}

/**
 * Normalizes a transform space to 'world' | 'local'.
 * @param {unknown} space
 * @returns {'world' | 'local'}
 */
function normalizeSpace(space) {
  return space === 'local' ? 'local' : 'world';
}

/**
 * Copies a 3-element vector into a target typed array with safe finite fallbacks.
 * @param {Float64Array|Float32Array} out
 * @param {ArrayLike<number>|null|undefined} src
 * @param {number} fallback
 */
function copyVec3(out, src, fallback) {
  if (src && src.length >= 3) {
    out[0] = Number.isFinite(src[0]) ? src[0] : fallback;
    out[1] = Number.isFinite(src[1]) ? src[1] : fallback;
    out[2] = Number.isFinite(src[2]) ? src[2] : fallback;
  } else {
    out[0] = fallback;
    out[1] = fallback;
    out[2] = fallback;
  }
}

/**
 * Resolves the active snap increment for a given transform mode from snapConfig.
 * @param {number | Record<string, unknown> | null | undefined} snapConfig
 * @param {'move' | 'rotate' | 'scale'} mode
 * @returns {number}
 */
function resolveSnapStep(snapConfig, mode) {
  if (snapConfig == null) return 0;
  if (typeof snapConfig === 'number') {
    return Number.isFinite(snapConfig) && snapConfig > 0 ? snapConfig : 0;
  }
  if (typeof snapConfig !== 'object' || snapConfig.enabled === false) return 0;

  let raw = 0;
  if (mode === 'move') {
    raw = snapConfig.grid ?? snapConfig.move ?? snapConfig.translate ?? snapConfig.position ?? snapConfig.step ?? 0;
  } else if (mode === 'rotate') {
    raw = snapConfig.angle ?? snapConfig.rotate ?? snapConfig.rotation ?? snapConfig.step ?? 0;
  } else {
    raw = snapConfig.scale ?? snapConfig.step ?? 0;
  }
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : 0;
}

/**
 * Computes the closest parameter `t` along axis line `O + t * A` to camera-origin ray `s * D`.
 * Returns `NaN` when the ray is nearly parallel to the axis.
 * @param {number} dx Ray unit X
 * @param {number} dy Ray unit Y
 * @param {number} dz Ray unit Z
 * @param {number} ox Camera-relative origin X
 * @param {number} oy Camera-relative origin Y
 * @param {number} oz Camera-relative origin Z
 * @param {number} ax Axis unit X
 * @param {number} ay Axis unit Y
 * @param {number} az Axis unit Z
 * @returns {number}
 */
function projectRayOntoAxis(dx, dy, dz, ox, oy, oz, ax, ay, az) {
  const b = ax * dx + ay * dy + az * dz;
  const denom = 1 - b * b;
  if (denom < 1e-5) return NaN;
  const c = ox * ax + oy * ay + oz * az;
  const f = ox * dx + oy * dy + oz * dz;
  return (b * f - c) / denom;
}

/**
 * Intersects a camera-origin ray `s * D` with the plane `(P - O) . A = 0`.
 * Writes `P - O` into `outVec` and returns `true` when intersection is valid and non-degenerate.
 * @param {Float32Array} outVec
 * @param {number} dx
 * @param {number} dy
 * @param {number} dz
 * @param {number} ox
 * @param {number} oy
 * @param {number} oz
 * @param {number} ax
 * @param {number} ay
 * @param {number} az
 * @returns {boolean}
 */
function intersectRayRotationPlane(outVec, dx, dy, dz, ox, oy, oz, ax, ay, az) {
  const denom = dx * ax + dy * ay + dz * az;
  if (Math.abs(denom) < 0.15) return false;
  const s = (ox * ax + oy * ay + oz * az) / denom;
  if (!Number.isFinite(s) || s <= 0) return false;
  const vx = dx * s - ox;
  const vy = dy * s - oy;
  const vz = dz * s - oz;
  const lenSq = vx * vx + vy * vy + vz * vz;
  if (lenSq < 1e-8) return false;
  outVec[0] = vx;
  outVec[1] = vy;
  outVec[2] = vz;
  return true;
}

/**
 * Creates an interactive 3D viewport gizmo hover and drag controller.
 */
export function createGizmoController() {
  // Pre-allocated scratch buffers (zero per-frame allocations in hot paths)
  const scratchRay = new Float32Array(3);
  const scratchStartRay = new Float32Array(3);
  const scratchBaseAxis = new Float32Array(3);
  const scratchQuat = new Float32Array(4);
  const scratchV0 = new Float32Array(3);
  const scratchV1 = new Float32Array(3);

  // Persistent drag session state
  let hoverAxis = null;
  let dragging = false;
  let hasMoved = false;
  /** @type {'x' | 'y' | 'z' | null} */
  let activeAxis = null;
  /** @type {'move' | 'rotate' | 'scale' | null} */
  let activeMode = null;
  /** @type {'world' | 'local'} */
  let activeSpace = 'world';
  /** @type {string | null} */
  let activeEntityId = null;

  const startPosition = [0, 0, 0];
  const startRotation = [0, 0, 0];
  const startScale = [1, 1, 1];
  const gizmoWorldPos = new Float64Array(3);
  const startCameraPos = new Float64Array(3);
  const activeAxisVec = new Float32Array(3);
  const startInvViewProj = new Float32Array(16);
  let hasStartInvViewProj = false;
  let startNdcX = 0;
  let startNdcY = 0;

  /**
   * Computes the 3D unit axis vector for the active drag session (world or local space).
   * @param {'x' | 'y' | 'z'} axis
   * @param {'world' | 'local'} space
   */
  function computeActiveAxisVector(axis, space) {
    scratchBaseAxis[0] = axis === 'x' ? 1 : 0;
    scratchBaseAxis[1] = axis === 'y' ? 1 : 0;
    scratchBaseAxis[2] = axis === 'z' ? 1 : 0;

    if (space === 'local') {
      fromEuler(scratchQuat, startRotation[0], startRotation[1], startRotation[2]);
      rotateVec3(activeAxisVec, scratchQuat, scratchBaseAxis);
      const len = Math.hypot(activeAxisVec[0], activeAxisVec[1], activeAxisVec[2]) || 1;
      activeAxisVec[0] /= len;
      activeAxisVec[1] /= len;
      activeAxisVec[2] /= len;
    } else {
      activeAxisVec[0] = scratchBaseAxis[0];
      activeAxisVec[1] = scratchBaseAxis[1];
      activeAxisVec[2] = scratchBaseAxis[2];
    }
  }

  /**
   * Tests which gizmo axis ('x' | 'y' | 'z') is hit at normalized device coordinates.
   * Accepts either camera-relative `gizmoWorldPos` (when `cameraPos` is omitted)
   * or world-space `gizmoWorldPos` together with `cameraPos`.
   * @param {number} ndcX
   * @param {number} ndcY
   * @param {Float32Array} invViewProj
   * @param {ArrayLike<number>} gizmoPos
   * @param {number} [gizmoSize=1.5]
   * @param {ArrayLike<number>|null} [cameraPos=null]
   * @returns {'x' | 'y' | 'z' | null}
   */
  function hitTestAxis(ndcX, ndcY, invViewProj, gizmoPos, gizmoSize = 1.5, cameraPos = null) {
    if (
      !invViewProj
      || !gizmoPos
      || gizmoPos.length < 3
      || !Number.isFinite(ndcX)
      || !Number.isFinite(ndcY)
    ) {
      return null;
    }

    screenRayFromNdc(scratchRay, invViewProj, ndcX, ndcY);

    let ox = gizmoPos[0];
    let oy = gizmoPos[1];
    let oz = gizmoPos[2];
    if (cameraPos && cameraPos.length >= 3) {
      ox -= cameraPos[0];
      oy -= cameraPos[1];
      oz -= cameraPos[2];
    }

    const scale = Number.isFinite(gizmoSize) && gizmoSize > 0
      ? gizmoSize
      : Math.max(0.8, Math.hypot(ox, oy, oz) * 0.16);

    return pickGizmoAxis(ox, oy, oz, scratchRay[0], scratchRay[1], scratchRay[2], scale);
  }

  /**
   * Begins an interactive gizmo drag session along a chosen axis.
   * @param {{
   *   axis: 'x' | 'y' | 'z',
   *   mode?: 'move' | 'rotate' | 'scale',
   *   space?: 'world' | 'local',
   *   entityId?: string | null,
   *   startPosition?: ArrayLike<number>,
   *   startRotation?: ArrayLike<number>,
   *   startScale?: ArrayLike<number>,
   *   startNdcX?: number,
   *   startNdcY?: number,
   *   gizmoWorldPos?: ArrayLike<number>,
   *   invViewProj?: Float32Array,
   *   cameraPos?: ArrayLike<number>,
   * }} params
   * @returns {boolean} True when drag started successfully.
   */
  function beginDrag(params) {
    if (!params || typeof params !== 'object') return false;
    const axis = normalizeAxis(params.axis);
    if (!axis) return false;

    activeAxis = axis;
    activeMode = normalizeMode(params.mode);
    activeSpace = normalizeSpace(params.space);
    activeEntityId = params.entityId ?? null;

    copyVec3(startPosition, params.startPosition, 0);
    copyVec3(startRotation, params.startRotation, 0);
    copyVec3(startScale, params.startScale, 1);
    copyVec3(gizmoWorldPos, params.gizmoWorldPos ?? params.startPosition, 0);
    copyVec3(startCameraPos, params.cameraPos, 0);

    startNdcX = Number.isFinite(params.startNdcX) ? params.startNdcX : 0;
    startNdcY = Number.isFinite(params.startNdcY) ? params.startNdcY : 0;

    if (params.invViewProj && params.invViewProj.length >= 16) {
      for (let i = 0; i < 16; i += 1) startInvViewProj[i] = params.invViewProj[i];
      hasStartInvViewProj = true;
    } else {
      hasStartInvViewProj = false;
    }

    computeActiveAxisVector(activeAxis, activeSpace);
    dragging = true;
    hasMoved = false;
    return true;
  }

  /**
   * Updates the active gizmo drag from current pointer NDC coordinates and returns
   * the live solved `{ position, rotation, scale }`.
   * @param {{
   *   ndcX: number,
   *   ndcY: number,
   *   invViewProj?: Float32Array,
   *   cameraPos?: ArrayLike<number>,
   *   snapConfig?: number | { enabled?: boolean, grid?: number, move?: number, angle?: number, rotate?: number, scale?: number, step?: number } | null,
   * }} params
   * @returns {{ position: [number, number, number], rotation: [number, number, number], scale: [number, number, number] } | null}
   */
  function updateDrag(params) {
    if (!dragging || !activeAxis || !activeMode) return null;
    if (!params || !Number.isFinite(params.ndcX) || !Number.isFinite(params.ndcY)) return null;

    const curInvVP = (params.invViewProj && params.invViewProj.length >= 16)
      ? params.invViewProj
      : (hasStartInvViewProj ? startInvViewProj : null);
    const refInvVP = hasStartInvViewProj ? startInvViewProj : curInvVP;

    const camX = params.cameraPos && params.cameraPos.length >= 3 ? params.cameraPos[0] : startCameraPos[0];
    const camY = params.cameraPos && params.cameraPos.length >= 3 ? params.cameraPos[1] : startCameraPos[1];
    const camZ = params.cameraPos && params.cameraPos.length >= 3 ? params.cameraPos[2] : startCameraPos[2];

    const ox = gizmoWorldPos[0] - camX;
    const oy = gizmoWorldPos[1] - camY;
    const oz = gizmoWorldPos[2] - camZ;

    const ax = activeAxisVec[0];
    const ay = activeAxisVec[1];
    const az = activeAxisVec[2];

    const snapStep = resolveSnapStep(params.snapConfig, activeMode);

    let position = [startPosition[0], startPosition[1], startPosition[2]];
    let rotation = [startRotation[0], startRotation[1], startRotation[2]];
    let scale = [startScale[0], startScale[1], startScale[2]];

    if (activeMode === 'move') {
      let dragDistance = 0;
      if (curInvVP && refInvVP) {
        screenRayFromNdc(scratchStartRay, refInvVP, startNdcX, startNdcY);
        screenRayFromNdc(scratchRay, curInvVP, params.ndcX, params.ndcY);
        const t0 = projectRayOntoAxis(scratchStartRay[0], scratchStartRay[1], scratchStartRay[2], ox, oy, oz, ax, ay, az);
        const t1 = projectRayOntoAxis(scratchRay[0], scratchRay[1], scratchRay[2], ox, oy, oz, ax, ay, az);
        if (Number.isFinite(t0) && Number.isFinite(t1)) {
          dragDistance = t1 - t0;
        }
      } else {
        dragDistance = (params.ndcX - startNdcX) * 5;
      }

      const moveAxis = activeSpace === 'local' ? [ax, ay, az] : activeAxis;
      const solved = solveAxisMoveDelta({
        startPosition,
        axis: moveAxis,
        dragDistance,
        snapStep,
      });
      position = solved.position;
      if (
        Math.abs(solved.delta[0]) > 1e-9
        || Math.abs(solved.delta[1]) > 1e-9
        || Math.abs(solved.delta[2]) > 1e-9
      ) {
        hasMoved = true;
      }
    } else if (activeMode === 'rotate') {
      let dragAngle = 0;
      let solvedPlane = false;
      if (curInvVP && refInvVP) {
        screenRayFromNdc(scratchStartRay, refInvVP, startNdcX, startNdcY);
        screenRayFromNdc(scratchRay, curInvVP, params.ndcX, params.ndcY);
        const hit0 = intersectRayRotationPlane(scratchV0, scratchStartRay[0], scratchStartRay[1], scratchStartRay[2], ox, oy, oz, ax, ay, az);
        const hit1 = intersectRayRotationPlane(scratchV1, scratchRay[0], scratchRay[1], scratchRay[2], ox, oy, oz, ax, ay, az);
        if (hit0 && hit1) {
          const len0 = Math.hypot(scratchV0[0], scratchV0[1], scratchV0[2]);
          const len1 = Math.hypot(scratchV1[0], scratchV1[1], scratchV1[2]);
          const invLen = 1 / (len0 * len1);
          const dot = (scratchV0[0] * scratchV1[0] + scratchV0[1] * scratchV1[1] + scratchV0[2] * scratchV1[2]) * invLen;
          const cx = scratchV0[1] * scratchV1[2] - scratchV0[2] * scratchV1[1];
          const cy = scratchV0[2] * scratchV1[0] - scratchV0[0] * scratchV1[2];
          const cz = scratchV0[0] * scratchV1[1] - scratchV0[1] * scratchV1[0];
          const sin = (cx * ax + cy * ay + cz * az) * invLen;
          dragAngle = Math.atan2(sin, dot);
          solvedPlane = true;
        }
      }
      if (!solvedPlane) {
        dragAngle = ((params.ndcX - startNdcX) + (params.ndcY - startNdcY)) * Math.PI;
      }

      const solved = solveAxisRotateDelta({
        startRotation,
        axis: activeAxis,
        dragAngle,
        snapStep,
      });
      rotation = solved.rotation;
      if (
        Math.abs(solved.delta[0]) > 1e-9
        || Math.abs(solved.delta[1]) > 1e-9
        || Math.abs(solved.delta[2]) > 1e-9
      ) {
        hasMoved = true;
      }
    } else if (activeMode === 'scale') {
      let dragDelta = 0;
      if (curInvVP && refInvVP) {
        screenRayFromNdc(scratchStartRay, refInvVP, startNdcX, startNdcY);
        screenRayFromNdc(scratchRay, curInvVP, params.ndcX, params.ndcY);
        const t0 = projectRayOntoAxis(scratchStartRay[0], scratchStartRay[1], scratchStartRay[2], ox, oy, oz, ax, ay, az);
        const t1 = projectRayOntoAxis(scratchRay[0], scratchRay[1], scratchRay[2], ox, oy, oz, ax, ay, az);
        if (Number.isFinite(t0) && Number.isFinite(t1)) {
          dragDelta = t1 - t0;
        }
      } else {
        dragDelta = (params.ndcX - startNdcX) * 2;
      }

      const solved = solveAxisScaleDelta({
        startScale,
        axis: activeAxis,
        dragDelta,
        snapStep,
      });
      scale = solved.scale;
      if (
        Math.abs(solved.delta[0]) > 1e-9
        || Math.abs(solved.delta[1]) > 1e-9
        || Math.abs(solved.delta[2]) > 1e-9
      ) {
        hasMoved = true;
      }
    }

    return { position, rotation, scale };
  }

  /**
   * Ends the active gizmo drag session and resets active drag state.
   * @returns {{ committed: boolean, entityId: string | null, axis: 'x' | 'y' | 'z' | null, mode: 'move' | 'rotate' | 'scale' | null }}
   */
  function endDrag() {
    if (!dragging) {
      return { committed: false, entityId: null, axis: null, mode: null };
    }
    const result = {
      committed: hasMoved,
      entityId: activeEntityId,
      axis: activeAxis,
      mode: activeMode,
    };
    dragging = false;
    hasMoved = false;
    activeAxis = null;
    activeMode = null;
    activeEntityId = null;
    hasStartInvViewProj = false;
    return result;
  }

  /**
   * Sets the currently hovered gizmo axis.
   * @param {'x' | 'y' | 'z' | null} axis
   */
  function setHoverAxis(axis) {
    hoverAxis = normalizeAxis(axis);
  }

  /** @returns {'x' | 'y' | 'z' | null} */
  function getHoverAxis() {
    return hoverAxis;
  }

  /** @returns {'x' | 'y' | 'z' | null} */
  function getActiveAxis() {
    return dragging ? activeAxis : null;
  }

  /** @returns {boolean} */
  function isDragging() {
    return dragging;
  }

  return {
    hitTestAxis,
    beginDrag,
    updateDrag,
    endDrag,
    setHoverAxis,
    getHoverAxis,
    getActiveAxis,
    isDragging,
  };
}
