/**
 * Entity + material clipboard for copying and pasting across Voidwright v1.0 worlds.
 * Validates pasted results via `validateWorld`. Zero DOM globals, zero non-deterministic randomness.
 */

import { LIMITS, validateWorld } from '../world/validate.js';

function cloneValue(value) {
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

/**
 * Generates a deterministic unique entity ID respecting Voidwright's 128-char string limit.
 * @param {string} baseId
 * @param {Set<string>} existingIds
 * @returns {string}
 */
function makeUniquePasteId(baseId, existingIds) {
  if (!existingIds.has(baseId)) {
    existingIds.add(baseId);
    return baseId;
  }
  const cleanBase = baseId.replace(/_paste\d*$/, '');
  let counter = 1;
  while (true) {
    const suffix = counter === 1 ? '_paste' : `_paste${counter}`;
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
 * Creates an in-memory editor clipboard for Voidwright entities and their referenced assets.
 */
export function createClipboard() {
  /** @type {{ entities: object[], materials: object[], meshes: object[] } | null} */
  let buffer = null;

  return {
    /**
     * Copies the selected entities and their referenced materials (and meshes) from `worldSpec`.
     * @param {object} worldSpec
     * @param {string[]} entityIds
     * @returns {number} Number of entities copied.
     */
    copy(worldSpec, entityIds) {
      const entities = Array.isArray(worldSpec?.entities) ? worldSpec.entities : [];
      const materials = Array.isArray(worldSpec?.materials) ? worldSpec.materials : [];
      const meshes = Array.isArray(worldSpec?.meshes) ? worldSpec.meshes : [];
      const targetSet = new Set(Array.isArray(entityIds) ? entityIds : []);

      const selectedEntities = entities.filter((e) => targetSet.has(e.id));
      if (selectedEntities.length === 0) {
        return 0;
      }

      const neededMatIds = new Set();
      const neededMeshIds = new Set();
      for (let i = 0; i < selectedEntities.length; i += 1) {
        const ent = selectedEntities[i];
        if (typeof ent.material === 'string') neededMatIds.add(ent.material);
        if (ent.prim === 'mesh' && typeof ent.mesh === 'string') neededMeshIds.add(ent.mesh);
      }

      buffer = {
        entities: selectedEntities.map((e) => cloneValue(e)),
        materials: materials.filter((m) => neededMatIds.has(m.id)).map((m) => cloneValue(m)),
        meshes: meshes.filter((m) => neededMeshIds.has(m.id)).map((m) => cloneValue(m)),
      };

      return buffer.entities.length;
    },

    /**
     * Returns true if the clipboard currently holds copied entity data.
     * @returns {boolean}
     */
    hasData() {
      return buffer !== null && buffer.entities.length > 0;
    },

    /**
     * Pastes copied entities (and any missing referenced materials/meshes) into a cloned `worldSpec`.
     * Ensures unique IDs, remaps internal parent references, and validates via `validateWorld`.
     * @param {object} worldSpec
     * @param {[number, number, number]} [offset=[2, 0, 0]]
     * @returns {{ worldSpec: object, pastedIds: string[] }}
     */
    paste(worldSpec, offset = [2, 0, 0]) {
      if (!Array.isArray(offset) || offset.length !== 3 || !offset.every(Number.isFinite)) {
        throw new RangeError('offset must be a 3-element array of finite numbers');
      }

      const nextWorld = cloneValue(worldSpec);
      if (!buffer || buffer.entities.length === 0) {
        return { worldSpec: nextWorld, pastedIds: [] };
      }

      if (!Array.isArray(nextWorld.materials)) nextWorld.materials = [];
      if (!Array.isArray(nextWorld.meshes)) nextWorld.meshes = [];
      if (!Array.isArray(nextWorld.entities)) nextWorld.entities = [];

      // Merge any referenced materials not yet present in target worldSpec
      const existingMatIds = new Set(nextWorld.materials.map((m) => m.id));
      for (let i = 0; i < buffer.materials.length; i += 1) {
        const mat = buffer.materials[i];
        if (!existingMatIds.has(mat.id)) {
          nextWorld.materials.push(cloneValue(mat));
          existingMatIds.add(mat.id);
        }
      }

      // Merge any referenced meshes not yet present in target worldSpec
      const existingMeshIds = new Set(nextWorld.meshes.map((m) => m.id));
      for (let i = 0; i < buffer.meshes.length; i += 1) {
        const mesh = buffer.meshes[i];
        if (!existingMeshIds.has(mesh.id)) {
          nextWorld.meshes.push(cloneValue(mesh));
          existingMeshIds.add(mesh.id);
        }
      }

      const existingEntityIds = new Set(nextWorld.entities.map((e) => e.id));
      const originalTargetIds = new Set(existingEntityIds);

      /** @type {Map<string, string>} */
      const idMap = new Map();
      for (let i = 0; i < buffer.entities.length; i += 1) {
        const src = buffer.entities[i];
        idMap.set(src.id, makeUniquePasteId(src.id, existingEntityIds));
      }

      /** @type {string[]} */
      const pastedIds = [];
      for (let i = 0; i < buffer.entities.length; i += 1) {
        const src = buffer.entities[i];
        const copy = cloneValue(src);
        const newId = idMap.get(src.id);
        copy.id = newId;

        const parentInBatch = typeof copy.parent === 'string' && idMap.has(copy.parent);
        if (parentInBatch) {
          copy.parent = idMap.get(copy.parent);
        } else {
          if (typeof copy.parent === 'string' && !originalTargetIds.has(copy.parent)) {
            delete copy.parent;
          }
          if (Array.isArray(copy.position) && copy.position.length === 3) {
            copy.position = [
              copy.position[0] + offset[0],
              copy.position[1] + offset[1],
              copy.position[2] + offset[2],
            ];
          }
        }

        nextWorld.entities.push(copy);
        pastedIds.push(newId);
      }

      const validation = validateWorld(nextWorld);
      if (!validation.ok) {
        throw new Error(`Clipboard paste produced invalid world:\n- ${validation.errors.join('\n- ')}`);
      }

      return { worldSpec: nextWorld, pastedIds };
    },
  };
}
