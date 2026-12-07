/**
 * Pure-data batch entity operations for the Voidwright editor.
 * Every operation returns a deep-cloned `worldSpec` alongside updated `selectedIds`.
 * Zero DOM globals, zero npm dependencies, zero non-deterministic randomness.
 */

import { LIMITS } from '../world/validate.js';

const AXIS_INDEX = Object.freeze({ x: 0, y: 1, z: 2 });
const VALID_ALIGN_MODES = new Set(['min', 'center', 'max']);

function cloneValue(value) {
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

/**
 * Validates and resolves an axis name (`'x' | 'y' | 'z'`) to its index (`0 | 1 | 2`).
 * @param {'x' | 'y' | 'z'} axis
 * @returns {0 | 1 | 2}
 */
function resolveAxisIndex(axis) {
  if (!(axis in AXIS_INDEX)) {
    throw new RangeError(`Invalid axis "${String(axis)}" (expected "x", "y", or "z")`);
  }
  return AXIS_INDEX[axis];
}

/**
 * Generates a deterministic unique entity ID respecting Voidwright's max string length (128).
 * @param {string} baseId
 * @param {Set<string>} existingIds
 * @returns {string}
 */
function makeUniqueId(baseId, existingIds) {
  const cleanBase = baseId.replace(/_copy\d*$/, '');
  let counter = 1;
  while (true) {
    const suffix = counter === 1 ? '_copy' : `_copy${counter}`;
    const maxBaseLen = Math.max(1, LIMITS.maxStringLength - suffix.length);
    const candidate = `${cleanBase.slice(0, maxBaseLen)}${suffix}`;
    if (!existingIds.has(candidate)) {
      existingIds.add(candidate);
      return candidate;
    }
    counter += 1;
  }
}

/**
 * Formats a duplicate entity display name within Voidwright's 128-char limit.
 * @param {string | undefined} name
 * @param {string} fallbackId
 * @returns {string}
 */
function makeCopyName(name, fallbackId) {
  const base = typeof name === 'string' && name.length > 0 ? name : fallbackId;
  const suffix = ' (Copy)';
  if (base.endsWith(suffix)) return base.slice(0, LIMITS.maxStringLength);
  const maxBaseLen = Math.max(1, LIMITS.maxStringLength - suffix.length);
  return `${base.slice(0, maxBaseLen)}${suffix}`;
}

/**
 * Duplicates the specified entities with deterministic unique IDs and position offset,
 * preserving materials, properties, and internal parent-child relationships.
 * @param {object} worldSpec
 * @param {string[]} entityIds
 * @param {[number, number, number]} [offset=[2, 0, 0]]
 * @returns {{ worldSpec: object, selectedIds: string[] }}
 */
export function duplicateEntities(worldSpec, entityIds, offset = [2, 0, 0]) {
  if (!Array.isArray(offset) || offset.length !== 3 || !offset.every(Number.isFinite)) {
    throw new RangeError('offset must be a 3-element array of finite numbers');
  }

  const nextWorld = cloneValue(worldSpec);
  const entities = Array.isArray(nextWorld.entities) ? nextWorld.entities : [];
  const targetSet = new Set(Array.isArray(entityIds) ? entityIds : []);
  const existingIds = new Set(entities.map((e) => e.id));

  const sourceEntities = entities.filter((e) => targetSet.has(e.id));
  if (sourceEntities.length === 0) {
    return { worldSpec: nextWorld, selectedIds: [] };
  }

  /** @type {Map<string, string>} */
  const idMap = new Map();
  for (let i = 0; i < sourceEntities.length; i += 1) {
    const src = sourceEntities[i];
    idMap.set(src.id, makeUniqueId(src.id, existingIds));
  }

  /** @type {string[]} */
  const duplicatedIds = [];
  for (let i = 0; i < sourceEntities.length; i += 1) {
    const src = sourceEntities[i];
    const copy = cloneValue(src);
    const newId = idMap.get(src.id);
    copy.id = newId;
    if (copy.name !== undefined) {
      copy.name = makeCopyName(copy.name, src.id);
    }

    const parentAlsoDuplicated = typeof copy.parent === 'string' && idMap.has(copy.parent);
    if (parentAlsoDuplicated) {
      copy.parent = idMap.get(copy.parent);
    } else if (Array.isArray(copy.position) && copy.position.length === 3) {
      copy.position = [
        copy.position[0] + offset[0],
        copy.position[1] + offset[1],
        copy.position[2] + offset[2],
      ];
    }

    entities.push(copy);
    duplicatedIds.push(newId);
  }

  return { worldSpec: nextWorld, selectedIds: duplicatedIds };
}

/**
 * Deletes the specified entities and any descendants whose ancestor was deleted.
 * @param {object} worldSpec
 * @param {string[]} entityIds
 * @returns {{ worldSpec: object, selectedIds: string[] }}
 */
export function deleteEntities(worldSpec, entityIds) {
  const nextWorld = cloneValue(worldSpec);
  const entities = Array.isArray(nextWorld.entities) ? nextWorld.entities : [];
  const initialSet = new Set(Array.isArray(entityIds) ? entityIds : []);

  if (initialSet.size === 0) {
    return { worldSpec: nextWorld, selectedIds: [] };
  }

  /** @type {Map<string, string[]>} */
  const childrenMap = new Map();
  for (let i = 0; i < entities.length; i += 1) {
    const ent = entities[i];
    if (typeof ent.parent === 'string' && ent.parent.length > 0) {
      if (!childrenMap.has(ent.parent)) childrenMap.set(ent.parent, []);
      childrenMap.get(ent.parent).push(ent.id);
    }
  }

  /** @type {Set<string>} */
  const toDelete = new Set();
  const queue = Array.from(initialSet);
  while (queue.length > 0) {
    const curr = queue.pop();
    if (toDelete.has(curr)) continue;
    toDelete.add(curr);
    const kids = childrenMap.get(curr);
    if (kids) {
      for (let i = 0; i < kids.length; i += 1) {
        if (!toDelete.has(kids[i])) queue.push(kids[i]);
      }
    }
  }

  nextWorld.entities = entities.filter((e) => !toDelete.has(e.id));
  return { worldSpec: nextWorld, selectedIds: [] };
}

/**
 * Aligns selected entities along `axis` (`'x' | 'y' | 'z'`) using `mode` (`'min' | 'center' | 'max'`).
 * @param {object} worldSpec
 * @param {string[]} entityIds
 * @param {'x' | 'y' | 'z'} [axis='x']
 * @param {'min' | 'center' | 'max'} [mode='center']
 * @returns {{ worldSpec: object, selectedIds: string[] }}
 */
export function alignEntities(worldSpec, entityIds, axis = 'x', mode = 'center') {
  const axisIdx = resolveAxisIndex(axis);
  if (!VALID_ALIGN_MODES.has(mode)) {
    throw new RangeError(`Invalid align mode "${String(mode)}" (expected "min", "center", or "max")`);
  }

  const nextWorld = cloneValue(worldSpec);
  const entities = Array.isArray(nextWorld.entities) ? nextWorld.entities : [];
  const targetSet = new Set(Array.isArray(entityIds) ? entityIds : []);
  const matched = entities.filter((e) => targetSet.has(e.id) && Array.isArray(e.position) && e.position.length === 3);
  const selectedIds = matched.map((e) => e.id);

  if (matched.length < 2) {
    return { worldSpec: nextWorld, selectedIds };
  }

  let minVal = Infinity;
  let maxVal = -Infinity;
  for (let i = 0; i < matched.length; i += 1) {
    const v = matched[i].position[axisIdx];
    if (v < minVal) minVal = v;
    if (v > maxVal) maxVal = v;
  }

  const targetVal = mode === 'min' ? minVal : mode === 'max' ? maxVal : (minVal + maxVal) / 2;
  for (let i = 0; i < matched.length; i += 1) {
    matched[i].position[axisIdx] = targetVal;
  }

  return { worldSpec: nextWorld, selectedIds };
}

/**
 * Evenly distributes 3 or more selected entities between their min and max positions along `axis`.
 * @param {object} worldSpec
 * @param {string[]} entityIds
 * @param {'x' | 'y' | 'z'} [axis='x']
 * @returns {{ worldSpec: object, selectedIds: string[] }}
 */
export function distributeEntities(worldSpec, entityIds, axis = 'x') {
  const axisIdx = resolveAxisIndex(axis);
  const nextWorld = cloneValue(worldSpec);
  const entities = Array.isArray(nextWorld.entities) ? nextWorld.entities : [];
  const targetSet = new Set(Array.isArray(entityIds) ? entityIds : []);
  const matched = entities.filter((e) => targetSet.has(e.id) && Array.isArray(e.position) && e.position.length === 3);
  const selectedIds = matched.map((e) => e.id);

  if (matched.length < 3) {
    return { worldSpec: nextWorld, selectedIds };
  }

  const sorted = matched.slice().sort((a, b) => a.position[axisIdx] - b.position[axisIdx]);
  const minVal = sorted[0].position[axisIdx];
  const maxVal = sorted[sorted.length - 1].position[axisIdx];
  const count = sorted.length;
  const step = (maxVal - minVal) / (count - 1);

  for (let i = 0; i < count; i += 1) {
    sorted[i].position[axisIdx] = i === count - 1 ? maxVal : minVal + step * i;
  }

  return { worldSpec: nextWorld, selectedIds };
}

/**
 * Snaps the positions of selected entities to the nearest multiple of `step`.
 * @param {object} worldSpec
 * @param {string[]} entityIds
 * @param {number} [step=1]
 * @returns {{ worldSpec: object, selectedIds: string[] }}
 */
export function snapEntitiesToGrid(worldSpec, entityIds, step = 1) {
  if (typeof step !== 'number' || !Number.isFinite(step) || step <= 0) {
    throw new RangeError('step must be a positive finite number');
  }

  const nextWorld = cloneValue(worldSpec);
  const entities = Array.isArray(nextWorld.entities) ? nextWorld.entities : [];
  const targetSet = new Set(Array.isArray(entityIds) ? entityIds : []);
  const selectedIds = [];

  for (let i = 0; i < entities.length; i += 1) {
    const ent = entities[i];
    if (!targetSet.has(ent.id) || !Array.isArray(ent.position) || ent.position.length !== 3) continue;
    selectedIds.push(ent.id);
    for (let k = 0; k < 3; k += 1) {
      const snapped = Math.round(ent.position[k] / step) * step;
      ent.position[k] = Object.is(snapped, -0) ? 0 : snapped;
    }
  }

  return { worldSpec: nextWorld, selectedIds };
}

/**
 * Resets transform of selected entities to position `[0, 0, 0]`, rotation `[0, 0, 0, 1]`, scale `1`.
 * @param {object} worldSpec
 * @param {string[]} entityIds
 * @returns {{ worldSpec: object, selectedIds: string[] }}
 */
export function resetEntityTransforms(worldSpec, entityIds) {
  const nextWorld = cloneValue(worldSpec);
  const entities = Array.isArray(nextWorld.entities) ? nextWorld.entities : [];
  const targetSet = new Set(Array.isArray(entityIds) ? entityIds : []);
  const selectedIds = [];

  for (let i = 0; i < entities.length; i += 1) {
    const ent = entities[i];
    if (!targetSet.has(ent.id)) continue;
    selectedIds.push(ent.id);
    ent.position = [0, 0, 0];
    ent.rotation = [0, 0, 0, 1];
    ent.scale = 1;
  }

  return { worldSpec: nextWorld, selectedIds };
}
