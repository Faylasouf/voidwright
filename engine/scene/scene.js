import { compose } from '../math/mat4.js';
import { fromEuler, multiply, normalize, rotateVec3 } from '../math/quat.js';
import { assertValidWorld } from '../world/validate.js';
import { BEHAVIOUR_BOB, BEHAVIOUR_ORBIT, BEHAVIOUR_SPIN, stepBehaviours } from './behaviours.js';

export const PRIM_SPHERE = 1;
export const PRIM_BOX = 2;
export const PRIM_TORUS = 3;
export const PRIM_MESH = 4;

const PRIM_MAP = {
  sphere: PRIM_SPHERE,
  box: PRIM_BOX,
  torus: PRIM_TORUS,
  mesh: PRIM_MESH,
};

// Scratch buffers for zero-allocation per-frame transform updates
const scratchRelPos = new Float32Array(3);
const scratchLocalPos = new Float32Array(3);
const scratchRotatedOffset = new Float32Array(3);
const scratchRot = new Float32Array(4);
const scratchParentRot = new Float32Array(4);
const scratchWorldRot = new Float32Array(4);
const scratchScale = new Float32Array(3);
const scratchMatrix = new Float32Array(16);

function parseHexColor(hex, out, offset) {
  const value = Number.parseInt(hex.slice(1), 16);
  out[offset] = ((value >> 16) & 255) / 255;
  out[offset + 1] = ((value >> 8) & 255) / 255;
  out[offset + 2] = (value & 255) / 255;
}

/**
 * Topologically orders entities so every parent appears before its children.
 * @param {Array<object>} entities
 * @returns {Array<object>}
 */
function sortParentBeforeChild(entities) {
  const byId = new Map();
  for (let i = 0; i < entities.length; i += 1) {
    byId.set(entities[i].id, entities[i]);
  }
  const visited = new Set();
  const ordered = [];

  function visit(entity) {
    if (visited.has(entity.id)) return;
    if (entity.parent && byId.has(entity.parent)) {
      visit(byId.get(entity.parent));
    }
    visited.add(entity.id);
    ordered.push(entity);
  }

  for (let i = 0; i < entities.length; i += 1) {
    visit(entities[i]);
  }
  return ordered;
}

/**
 * Builds a fixed-capacity Structure-of-Arrays (SoA) runtime scene from a world JSON object.
 * Validates the world first; throws on invalid data.
 *
 * @param {object} world Parsed `*.world.json` object.
 */
export function buildScene(world) {
  assertValidWorld(world);

  const ordered = sortParentBeforeChild(world.entities);
  const count = ordered.length;

  const materialIndexById = new Map();
  for (let i = 0; i < world.materials.length; i += 1) {
    materialIndexById.set(world.materials[i].id, i);
  }
  const meshIndexById = new Map();
  for (let i = 0; i < world.meshes.length; i += 1) {
    meshIndexById.set(world.meshes[i].id, i);
  }
  const entityIndexById = new Map();
  for (let i = 0; i < count; i += 1) {
    entityIndexById.set(ordered[i].id, i);
  }

  // SoA entity arrays (fixed capacity; never grown in the frame loop)
  const position = new Float64Array(count * 3);
  const worldPosition = new Float64Array(count * 3);
  const rotation = new Float32Array(count * 4);
  const worldRotation = new Float32Array(count * 4);
  const scale = new Float32Array(count * 3);
  const worldMatrix = new Float32Array(count * 16);
  const boundingRadius = new Float32Array(count);
  const color = new Float32Array(count * 3);
  const kind = new Uint16Array(count);
  const materialId = new Uint16Array(count);
  const meshId = new Int32Array(count);
  const flags = new Uint16Array(count);
  const parent = new Int32Array(count);
  const ids = new Array(count);

  // Count behaviours up front for fixed-capacity typed tables
  let behaviourCount = 0;
  for (let i = 0; i < count; i += 1) {
    if (Array.isArray(ordered[i].behaviours)) {
      behaviourCount += ordered[i].behaviours.length;
    }
  }

  const bType = new Uint8Array(behaviourCount);
  const bEntityIndex = new Int32Array(behaviourCount);
  const bParams = new Float32Array(behaviourCount * 6);
  const bBasePosition = new Float64Array(behaviourCount * 3);
  const bElapsed = new Float64Array(behaviourCount);

  let bWrite = 0;

  for (let i = 0; i < count; i += 1) {
    const ent = ordered[i];
    ids[i] = ent.id;
    kind[i] = PRIM_MAP[ent.prim] || PRIM_SPHERE;
    materialId[i] = materialIndexById.get(ent.material);
    meshId[i] = ent.prim === 'mesh' ? meshIndexById.get(ent.mesh) : -1;
    parent[i] = ent.parent ? entityIndexById.get(ent.parent) : -1;
    flags[i] = ent.light ? 1 : 0;

    const pOff = i * 3;
    position[pOff] = ent.position[0];
    position[pOff + 1] = ent.position[1];
    position[pOff + 2] = ent.position[2];

    const rOff = i * 4;
    if (Array.isArray(ent.rotation) && ent.rotation.length === 4) {
      scratchRot[0] = ent.rotation[0];
      scratchRot[1] = ent.rotation[1];
      scratchRot[2] = ent.rotation[2];
      scratchRot[3] = ent.rotation[3];
      normalize(scratchRot, scratchRot);
    } else if (Array.isArray(ent.rotation) && ent.rotation.length === 3) {
      fromEuler(scratchRot, ent.rotation[0], ent.rotation[1], ent.rotation[2]);
    } else {
      scratchRot[0] = 0;
      scratchRot[1] = 0;
      scratchRot[2] = 0;
      scratchRot[3] = 1;
    }
    rotation[rOff] = scratchRot[0];
    rotation[rOff + 1] = scratchRot[1];
    rotation[rOff + 2] = scratchRot[2];
    rotation[rOff + 3] = scratchRot[3];

    if (typeof ent.scale === 'number') {
      scale[pOff] = ent.scale;
      scale[pOff + 1] = ent.scale;
      scale[pOff + 2] = ent.scale;
    } else if (Array.isArray(ent.scale)) {
      scale[pOff] = ent.scale[0];
      scale[pOff + 1] = ent.scale[1];
      scale[pOff + 2] = ent.scale[2];
    } else {
      scale[pOff] = 1;
      scale[pOff + 1] = 1;
      scale[pOff + 2] = 1;
    }

    const maxScale = Math.max(Math.abs(scale[pOff]), Math.abs(scale[pOff + 1]), Math.abs(scale[pOff + 2]));
    boundingRadius[i] = maxScale;

    const matColor = world.materials[materialId[i]].color;
    parseHexColor(ent.color || matColor, color, pOff);

    if (Array.isArray(ent.behaviours)) {
      for (let k = 0; k < ent.behaviours.length; k += 1) {
        const bh = ent.behaviours[k];
        const bpOff = bWrite * 6;
        const bbOff = bWrite * 3;
        bEntityIndex[bWrite] = i;
        bBasePosition[bbOff] = position[pOff];
        bBasePosition[bbOff + 1] = position[pOff + 1];
        bBasePosition[bbOff + 2] = position[pOff + 2];

        if (bh.type === 'spin') {
          bType[bWrite] = BEHAVIOUR_SPIN;
          const ax = bh.axis ? bh.axis[0] : 0;
          const ay = bh.axis ? bh.axis[1] : 1;
          const az = bh.axis ? bh.axis[2] : 0;
          const len = Math.hypot(ax, ay, az) || 1;
          bParams[bpOff] = ax / len;
          bParams[bpOff + 1] = ay / len;
          bParams[bpOff + 2] = az / len;
          bParams[bpOff + 3] = bh.speed ?? 0;
        } else if (bh.type === 'orbit') {
          bType[bWrite] = BEHAVIOUR_ORBIT;
          const cx = bh.center ? bh.center[0] : 0;
          const cy = bh.center ? bh.center[1] : 0;
          const cz = bh.center ? bh.center[2] : 0;
          const dx = position[pOff] - cx;
          const dz = position[pOff + 2] - cz;
          const radius = Math.hypot(dx, dz);
          const phase = bh.phase !== undefined ? bh.phase : Math.atan2(dz, dx);
          bParams[bpOff] = cx;
          bParams[bpOff + 1] = cy;
          bParams[bpOff + 2] = cz;
          bParams[bpOff + 3] = bh.speed ?? 0;
          bParams[bpOff + 4] = phase;
          bParams[bpOff + 5] = radius;
        } else if (bh.type === 'bob') {
          bType[bWrite] = BEHAVIOUR_BOB;
          const ax = bh.axis ? bh.axis[0] : 0;
          const ay = bh.axis ? bh.axis[1] : 1;
          const az = bh.axis ? bh.axis[2] : 0;
          const len = Math.hypot(ax, ay, az) || 1;
          bParams[bpOff] = ax / len;
          bParams[bpOff + 1] = ay / len;
          bParams[bpOff + 2] = az / len;
          bParams[bpOff + 3] = bh.amplitude ?? 0.5;
          bParams[bpOff + 4] = bh.speed ?? 1;
          bParams[bpOff + 5] = bh.phase ?? 0;
        }

        bWrite += 1;
      }
    }
  }

  const scene = {
    count,
    ids,
    entityIndexById,
    position,
    worldPosition,
    rotation,
    worldRotation,
    scale,
    worldMatrix,
    boundingRadius,
    color,
    kind,
    materialId,
    meshId,
    flags,
    parent,
    behaviours: {
      count: behaviourCount,
      type: bType,
      entityIndex: bEntityIndex,
      params: bParams,
      basePosition: bBasePosition,
      elapsed: bElapsed,
    },
  };

  updateTransforms(scene, 0, 0, 0);
  return scene;
}

/**
 * Computes parent-before-child 64-bit world positions and 32-bit camera-relative
 * model matrices (ADR 0005) with zero per-frame allocations.
 *
 * @param {object} scene
 * @param {number} camX 64-bit camera X
 * @param {number} camY 64-bit camera Y
 * @param {number} camZ 64-bit camera Z
 */
export function updateTransforms(scene, camX = 0, camY = 0, camZ = 0) {
  const count = scene.count;
  const pos = scene.position;
  const wPos = scene.worldPosition;
  const rot = scene.rotation;
  const wRot = scene.worldRotation;
  const scl = scene.scale;
  const wMat = scene.worldMatrix;
  const parents = scene.parent;

  for (let i = 0; i < count; i += 1) {
    const pOff = i * 3;
    const rOff = i * 4;
    const pIdx = parents[i];

    scratchRot[0] = rot[rOff];
    scratchRot[1] = rot[rOff + 1];
    scratchRot[2] = rot[rOff + 2];
    scratchRot[3] = rot[rOff + 3];

    if (pIdx < 0) {
      wPos[pOff] = pos[pOff];
      wPos[pOff + 1] = pos[pOff + 1];
      wPos[pOff + 2] = pos[pOff + 2];
      wRot[rOff] = scratchRot[0];
      wRot[rOff + 1] = scratchRot[1];
      wRot[rOff + 2] = scratchRot[2];
      wRot[rOff + 3] = scratchRot[3];
    } else {
      const ppOff = pIdx * 3;
      const prOff = pIdx * 4;

      scratchParentRot[0] = wRot[prOff];
      scratchParentRot[1] = wRot[prOff + 1];
      scratchParentRot[2] = wRot[prOff + 2];
      scratchParentRot[3] = wRot[prOff + 3];

      scratchLocalPos[0] = pos[pOff] * scl[ppOff];
      scratchLocalPos[1] = pos[pOff + 1] * scl[ppOff + 1];
      scratchLocalPos[2] = pos[pOff + 2] * scl[ppOff + 2];
      rotateVec3(scratchRotatedOffset, scratchParentRot, scratchLocalPos);

      wPos[pOff] = wPos[ppOff] + scratchRotatedOffset[0];
      wPos[pOff + 1] = wPos[ppOff + 1] + scratchRotatedOffset[1];
      wPos[pOff + 2] = wPos[ppOff + 2] + scratchRotatedOffset[2];

      multiply(scratchWorldRot, scratchParentRot, scratchRot);
      normalize(scratchWorldRot, scratchWorldRot);
      wRot[rOff] = scratchWorldRot[0];
      wRot[rOff + 1] = scratchWorldRot[1];
      wRot[rOff + 2] = scratchWorldRot[2];
      wRot[rOff + 3] = scratchWorldRot[3];
    }

    // Camera-relative subtraction in 64-bit before casting to 32-bit GPU matrix
    scratchRelPos[0] = wPos[pOff] - camX;
    scratchRelPos[1] = wPos[pOff + 1] - camY;
    scratchRelPos[2] = wPos[pOff + 2] - camZ;

    scratchWorldRot[0] = wRot[rOff];
    scratchWorldRot[1] = wRot[rOff + 1];
    scratchWorldRot[2] = wRot[rOff + 2];
    scratchWorldRot[3] = wRot[rOff + 3];

    scratchScale[0] = scl[pOff];
    scratchScale[1] = scl[pOff + 1];
    scratchScale[2] = scl[pOff + 2];

    compose(scratchMatrix, scratchRelPos, scratchWorldRot, scratchScale);
    const mOff = i * 16;
    for (let k = 0; k < 16; k += 1) {
      wMat[mOff + k] = scratchMatrix[k];
    }
  }
}

/**
 * Steps behaviours and updates camera-relative transforms in one deterministic pass.
 * @param {object} scene
 * @param {number} dtSec
 * @param {number} [camX=0]
 * @param {number} [camY=0]
 * @param {number} [camZ=0]
 */
export function stepScene(scene, dtSec, camX = 0, camY = 0, camZ = 0) {
  stepBehaviours(scene, dtSec);
  updateTransforms(scene, camX, camY, camZ);
}
