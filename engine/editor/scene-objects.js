/**
 * @fileoverview Scene Object Builders for Empty GameObjects (invisible transform pivots)
 * and Attachable Scene Cameras (follow / first-person / fixed).
 * All mutating helpers are pure: they never mutate the input `worldSpec` and validate via `validateWorld`.
 */

import { LIMITS, validateWorld } from '../world/validate.js';

/**
 * Supported scene camera modes.
 * @type {readonly ['follow', 'first-person', 'fixed']}
 */
export const CAMERA_MODES = Object.freeze(['follow', 'first-person', 'fixed']);

const VALID_CAMERA_MODES = new Set(CAMERA_MODES);

function isFiniteNum(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function isValidVec3(value) {
  return Array.isArray(value)
    && value.length === 3
    && isFiniteNum(value[0])
    && isFiniteNum(value[1])
    && isFiniteNum(value[2]);
}

function generateUniqueId(prefix, existingSet) {
  let index = 1;
  while (existingSet.has(`${prefix}-${index}`)) {
    index += 1;
  }
  return `${prefix}-${index}`;
}

function ensureValidMaterialId(worldSpec) {
  if (!Array.isArray(worldSpec.materials)) {
    worldSpec.materials = [];
  }
  for (let i = 0; i < worldSpec.materials.length; i += 1) {
    const mat = worldSpec.materials[i];
    if (mat && typeof mat === 'object' && typeof mat.id === 'string' && mat.id.length > 0) {
      return mat.id;
    }
  }
  const fallbackId = 'mat-scene-pivot';
  worldSpec.materials.push({
    id: fallbackId,
    kind: 'lit',
    color: '#8899aa',
    roughness: 0.5,
  });
  return fallbackId;
}

function validateCameraFields({ fov, near, far, isMain, mode, offset }, errors) {
  if (!isFiniteNum(fov) || fov <= 0 || fov >= 180) {
    errors.push('camera.fov must be a finite number in (0, 180)');
  }
  if (!isFiniteNum(near) || near <= 0) {
    errors.push('camera.near must be a positive finite number');
  }
  if (!isFiniteNum(far) || far <= 0) {
    errors.push('camera.far must be a positive finite number');
  } else if (isFiniteNum(near) && far <= near) {
    errors.push('camera.far must be greater than camera.near');
  }
  if (typeof isMain !== 'boolean') {
    errors.push('camera.isMain must be a boolean');
  }
  if (typeof mode !== 'string' || !VALID_CAMERA_MODES.has(mode)) {
    errors.push(`camera.mode must be one of: ${CAMERA_MODES.join(', ')}`);
  }
  if (!isValidVec3(offset)) {
    errors.push('camera.offset must be a 3-element array of finite numbers');
  }
}

function clearOtherMainCameras(entities, excludeEntityId = null) {
  for (let i = 0; i < entities.length; i += 1) {
    const ent = entities[i];
    if (!ent || typeof ent !== 'object') continue;
    if (excludeEntityId !== null && ent.id === excludeEntityId) continue;
    if (ent.camera && typeof ent.camera === 'object' && !Array.isArray(ent.camera)) {
      ent.camera.isMain = false;
    }
  }
}

function finalizeMutation(originalWorld, candidateWorld, preErrors, extra = {}) {
  if (preErrors.length > 0) {
    return { ok: false, worldSpec: originalWorld, entityId: null, errors: preErrors };
  }
  const validation = validateWorld(candidateWorld);
  if (!validation.ok) {
    return { ok: false, worldSpec: originalWorld, entityId: null, errors: validation.errors };
  }
  return { ok: true, worldSpec: candidateWorld, ...extra, errors: [] };
}

/**
 * Creates a clean invisible transform pivot (Empty GameObject) with `isGroupRoot: true`,
 * `prim: 'box'`, `scale: [1, 1, 1]`, and a guaranteed valid material reference.
 * Validated via `validateWorld`. Never mutates the input `worldSpec`.
 *
 * @param {object} worldSpec
 * @param {{
 *   name?: string,
 *   position?: number[],
 *   parent?: string | null,
 * }} [options]
 * @returns {{ ok: boolean, worldSpec: object, entityId: string | null, errors: string[] }}
 */
export function addEmptyEntity(
  worldSpec,
  { name = 'Empty Group', position = [0, 0, 0], parent = null } = {},
) {
  if (!worldSpec || typeof worldSpec !== 'object') {
    return { ok: false, worldSpec, entityId: null, errors: ['worldSpec must be an object'] };
  }

  const errors = [];
  if (typeof name !== 'string' || name.trim().length === 0) {
    errors.push('Empty entity name must be a non-empty string');
  } else if (name.trim().length > LIMITS.maxStringLength) {
    errors.push(`Empty entity name exceeds max length (${LIMITS.maxStringLength})`);
  }

  if (!isValidVec3(position)) {
    errors.push('position must be a 3-element array of finite numbers');
  }

  if (parent !== null && parent !== undefined) {
    if (typeof parent !== 'string' || parent.trim().length === 0) {
      errors.push('parent must be a non-empty entity id string or null');
    }
  }

  if (errors.length > 0) {
    return { ok: false, worldSpec, entityId: null, errors };
  }

  const next = structuredClone(worldSpec);
  if (!Array.isArray(next.entities)) next.entities = [];

  const entityIds = new Set(next.entities.map((e) => e?.id).filter((v) => typeof v === 'string'));
  if (parent !== null && parent !== undefined && !entityIds.has(parent)) {
    return {
      ok: false,
      worldSpec,
      entityId: null,
      errors: [`Parent entity "${parent}" not found`],
    };
  }

  const entityId = generateUniqueId('empty', entityIds);
  const materialId = ensureValidMaterialId(next);

  /** @type {Record<string, unknown>} */
  const entity = {
    id: entityId,
    name: name.trim(),
    isGroupRoot: true,
    prim: 'box',
    material: materialId,
    position: [position[0], position[1], position[2]],
    scale: [1, 1, 1],
  };

  if (parent !== null && parent !== undefined) {
    entity.parent = parent;
  }

  next.entities.push(entity);
  return finalizeMutation(worldSpec, next, errors, { entityId });
}

/**
 * Creates a real Scene Camera entity (`isGroupRoot: true`) with a validated `camera` component.
 * Automatically clears `isMain` on all other camera entities when `isMain: true`.
 * Validated via `validateWorld`. Never mutates the input `worldSpec`.
 *
 * @param {object} worldSpec
 * @param {{
 *   name?: string,
 *   position?: number[],
 *   parent?: string | null,
 *   fov?: number,
 *   near?: number,
 *   far?: number,
 *   isMain?: boolean,
 *   mode?: 'follow' | 'first-person' | 'fixed',
 *   offset?: number[],
 * }} [options]
 * @returns {{ ok: boolean, worldSpec: object, entityId: string | null, errors: string[] }}
 */
export function addCameraEntity(
  worldSpec,
  {
    name = 'Main Camera',
    position = [0, 3, -8],
    parent = null,
    fov = 60,
    near = 0.1,
    far = 2000,
    isMain = true,
    mode = 'follow',
    offset = [0, 3, -8],
  } = {},
) {
  if (!worldSpec || typeof worldSpec !== 'object') {
    return { ok: false, worldSpec, entityId: null, errors: ['worldSpec must be an object'] };
  }

  const errors = [];
  if (typeof name !== 'string' || name.trim().length === 0) {
    errors.push('Camera name must be a non-empty string');
  } else if (name.trim().length > LIMITS.maxStringLength) {
    errors.push(`Camera name exceeds max length (${LIMITS.maxStringLength})`);
  }

  if (!isValidVec3(position)) {
    errors.push('position must be a 3-element array of finite numbers');
  }

  if (parent !== null && parent !== undefined) {
    if (typeof parent !== 'string' || parent.trim().length === 0) {
      errors.push('parent must be a non-empty entity id string or null');
    }
  }

  validateCameraFields({ fov, near, far, isMain, mode, offset }, errors);

  if (errors.length > 0) {
    return { ok: false, worldSpec, entityId: null, errors };
  }

  const next = structuredClone(worldSpec);
  if (!Array.isArray(next.entities)) next.entities = [];

  const entityIds = new Set(next.entities.map((e) => e?.id).filter((v) => typeof v === 'string'));
  if (parent !== null && parent !== undefined && !entityIds.has(parent)) {
    return {
      ok: false,
      worldSpec,
      entityId: null,
      errors: [`Parent entity "${parent}" not found`],
    };
  }

  if (isMain) {
    clearOtherMainCameras(next.entities);
  }

  const entityId = generateUniqueId('camera', entityIds);
  const materialId = ensureValidMaterialId(next);

  /** @type {Record<string, unknown>} */
  const entity = {
    id: entityId,
    name: name.trim(),
    isGroupRoot: true,
    prim: 'box',
    material: materialId,
    position: [position[0], position[1], position[2]],
    scale: [1, 1, 1],
    camera: {
      fov,
      near,
      far,
      isMain,
      mode,
      offset: [offset[0], offset[1], offset[2]],
    },
  };

  if (parent !== null && parent !== undefined) {
    entity.parent = parent;
  }

  next.entities.push(entity);
  return finalizeMutation(worldSpec, next, errors, { entityId });
}

/**
 * Updates camera component properties (`fov`, `near`, `far`, `isMain`, `mode`, `offset`)
 * on an existing camera entity. Automatically clears `isMain` on other cameras when `patch.isMain === true`.
 * Validated via `validateWorld`. Never mutates the input `worldSpec`.
 *
 * @param {object} worldSpec
 * @param {string} entityId
 * @param {{
 *   fov?: number,
 *   near?: number,
 *   far?: number,
 *   isMain?: boolean,
 *   mode?: 'follow' | 'first-person' | 'fixed',
 *   offset?: number[],
 * }} patch
 * @returns {{ ok: boolean, worldSpec: object, entityId: string | null, camera?: object, errors: string[] }}
 */
export function updateCameraComponent(worldSpec, entityId, patch) {
  if (!worldSpec || typeof worldSpec !== 'object' || !Array.isArray(worldSpec.entities)) {
    return { ok: false, worldSpec, entityId: null, errors: ['worldSpec.entities must be an array'] };
  }
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    return { ok: false, worldSpec, entityId: null, errors: ['camera patch must be an object'] };
  }

  const idx = worldSpec.entities.findIndex((e) => e && e.id === entityId);
  if (idx === -1) {
    return { ok: false, worldSpec, entityId: null, errors: [`Entity "${entityId}" not found`] };
  }

  const target = worldSpec.entities[idx];
  if (!target.camera || typeof target.camera !== 'object' || Array.isArray(target.camera)) {
    return {
      ok: false,
      worldSpec,
      entityId: null,
      errors: [`Entity "${entityId}" does not have a camera component`],
    };
  }

  const nextCamera = {
    fov: patch.fov !== undefined ? patch.fov : target.camera.fov,
    near: patch.near !== undefined ? patch.near : target.camera.near,
    far: patch.far !== undefined ? patch.far : target.camera.far,
    isMain: patch.isMain !== undefined ? patch.isMain : Boolean(target.camera.isMain),
    mode: patch.mode !== undefined ? patch.mode : target.camera.mode,
    offset: patch.offset !== undefined
      ? (Array.isArray(patch.offset) ? [...patch.offset] : patch.offset)
      : (Array.isArray(target.camera.offset) ? [...target.camera.offset] : [0, 3, -8]),
  };

  const errors = [];
  validateCameraFields(nextCamera, errors);
  if (errors.length > 0) {
    return { ok: false, worldSpec, entityId: null, errors };
  }

  const next = structuredClone(worldSpec);
  if (nextCamera.isMain === true) {
    clearOtherMainCameras(next.entities, entityId);
  }
  next.entities[idx].camera = {
    ...next.entities[idx].camera,
    ...nextCamera,
    offset: [nextCamera.offset[0], nextCamera.offset[1], nextCamera.offset[2]],
  };

  return finalizeMutation(worldSpec, next, errors, {
    entityId,
    camera: { ...next.entities[idx].camera },
  });
}

/**
 * Returns the active main camera entity (`camera.isMain === true`) from `worldSpec`, or `null` if none exists.
 *
 * @param {object} worldSpec
 * @returns {object | null}
 */
export function getMainCameraEntity(worldSpec) {
  if (!worldSpec || typeof worldSpec !== 'object' || !Array.isArray(worldSpec.entities)) {
    return null;
  }
  for (let i = 0; i < worldSpec.entities.length; i += 1) {
    const ent = worldSpec.entities[i];
    if (ent && ent.camera && typeof ent.camera === 'object' && ent.camera.isMain === true) {
      return ent;
    }
  }
  return null;
}

/**
 * Promotes the specified camera entity to be the sole main camera (`isMain: true`),
 * setting `isMain: false` on all other camera entities.
 * Validated via `validateWorld`. Never mutates the input `worldSpec`.
 *
 * @param {object} worldSpec
 * @param {string} entityId
 * @returns {{ ok: boolean, worldSpec: object, entityId: string | null, errors: string[] }}
 */
export function setMainCamera(worldSpec, entityId) {
  if (!worldSpec || typeof worldSpec !== 'object' || !Array.isArray(worldSpec.entities)) {
    return { ok: false, worldSpec, entityId: null, errors: ['worldSpec.entities must be an array'] };
  }
  const idx = worldSpec.entities.findIndex((e) => e && e.id === entityId);
  if (idx === -1) {
    return { ok: false, worldSpec, entityId: null, errors: [`Entity "${entityId}" not found`] };
  }
  const target = worldSpec.entities[idx];
  if (!target.camera || typeof target.camera !== 'object' || Array.isArray(target.camera)) {
    return {
      ok: false,
      worldSpec,
      entityId: null,
      errors: [`Entity "${entityId}" does not have a camera component`],
    };
  }

  const next = structuredClone(worldSpec);
  clearOtherMainCameras(next.entities, entityId);
  next.entities[idx].camera.isMain = true;

  return finalizeMutation(worldSpec, next, [], { entityId });
}
