/**
 * Custom User Prefab Library for the Voidwright editor.
 * Captures complete entity subtrees (parent + descendants) with their referenced
 * materials and custom meshes into self-contained reusable prefabs, with
 * quota-safe storage persistence and deterministic ID remapping.
 *
 * Plain ES module, zero dependencies, pure Node-runnable.
 */

import { LIMITS, validateWorld } from '../world/validate.js';

export const DEFAULT_USER_PREFABS_KEY = 'voidwright.editor.userPrefabs.v1';
export const USER_PREFAB_FORMAT = 'voidwright-user-prefab';
export const USER_PREFAB_VERSION = '1.0';

function cloneValue(value) {
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

function resolveStorage(storageOption) {
  if (storageOption === null) return null;
  if (storageOption && typeof storageOption.getItem === 'function' && typeof storageOption.setItem === 'function') {
    return storageOption;
  }
  if (storageOption === undefined) {
    try {
      if (typeof globalThis !== 'undefined' && globalThis.localStorage &&
          typeof globalThis.localStorage.getItem === 'function' &&
          typeof globalThis.localStorage.setItem === 'function') {
        return globalThis.localStorage;
      }
    } catch {
      return null;
    }
  }
  return null;
}

function slugify(value) {
  const cleaned = String(value || 'prefab')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned.length > 0 ? cleaned : 'prefab';
}

function makeUniquePrefabId(name, existingMap) {
  const base = `prefab_${slugify(name)}`;
  const maxBase = Math.max(1, LIMITS.maxStringLength - 10);
  const trimmedBase = base.slice(0, maxBase);
  if (!existingMap.has(trimmedBase)) return trimmedBase;
  let counter = 2;
  while (true) {
    const candidate = `${trimmedBase}_${counter}`;
    if (!existingMap.has(candidate)) return candidate;
    counter += 1;
  }
}

function makeUniqueEntityId(baseId, existingIds) {
  const cleanBase = typeof baseId === 'string' && baseId.length > 0 ? baseId : 'entity';
  if (!existingIds.has(cleanBase)) {
    existingIds.add(cleanBase);
    return cleanBase;
  }
  const stripped = cleanBase.replace(/_inst\d*$/, '');
  let counter = 1;
  while (true) {
    const suffix = counter === 1 ? '_inst' : `_inst${counter}`;
    const maxBaseLen = Math.max(1, LIMITS.maxStringLength - suffix.length);
    const candidate = `${stripped.slice(0, maxBaseLen)}${suffix}`;
    if (!existingIds.has(candidate)) {
      existingIds.add(candidate);
      return candidate;
    }
    counter += 1;
  }
}

function isValidVec3(value) {
  return Array.isArray(value) && value.length === 3 && value.every((n) => typeof n === 'number' && Number.isFinite(n));
}

function validatePrefabRecord(candidate) {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return 'Prefab must be an object';
  }
  if (typeof candidate.name !== 'string' || candidate.name.trim().length === 0) {
    return 'Prefab name must be a non-empty string';
  }
  if (typeof candidate.rootId !== 'string' || candidate.rootId.length === 0) {
    return 'Prefab rootId must be a non-empty string';
  }
  if (!Array.isArray(candidate.entities) || candidate.entities.length === 0) {
    return 'Prefab entities must be a non-empty array';
  }
  const hasRoot = candidate.entities.some((e) => e && typeof e === 'object' && e.id === candidate.rootId);
  if (!hasRoot) {
    return `Prefab rootId "${candidate.rootId}" does not exist in prefab.entities`;
  }
  if (candidate.materials !== undefined && !Array.isArray(candidate.materials)) {
    return 'Prefab materials must be an array';
  }
  if (candidate.meshes !== undefined && !Array.isArray(candidate.meshes)) {
    return 'Prefab meshes must be an array';
  }
  return null;
}

/**
 * Collects `rootEntityId` and all of its descendants in breadth-first parent-before-child order.
 * Guarded against parent cycles.
 * @param {object[]} entities
 * @param {string} rootEntityId
 * @returns {object[]}
 */
function collectSubtreeEntities(entities, rootEntityId) {
  /** @type {Map<string, object>} */
  const byId = new Map();
  /** @type {Map<string, object[]>} */
  const childrenByParent = new Map();

  for (let i = 0; i < entities.length; i += 1) {
    const ent = entities[i];
    if (!ent || typeof ent !== 'object' || typeof ent.id !== 'string') continue;
    byId.set(ent.id, ent);
    if (typeof ent.parent === 'string' && ent.parent.length > 0) {
      let list = childrenByParent.get(ent.parent);
      if (!list) {
        list = [];
        childrenByParent.set(ent.parent, list);
      }
      list.push(ent);
    }
  }

  const root = byId.get(rootEntityId);
  if (!root) return [];

  /** @type {object[]} */
  const collected = [];
  /** @type {Set<string>} */
  const visited = new Set([root.id]);
  /** @type {object[]} */
  const queue = [root];

  while (queue.length > 0) {
    const current = queue.shift();
    collected.push(current);
    const children = childrenByParent.get(current.id);
    if (children) {
      for (let i = 0; i < children.length; i += 1) {
        const child = children[i];
        if (!visited.has(child.id)) {
          visited.add(child.id);
          queue.push(child);
        }
      }
    }
  }

  return collected;
}

/**
 * Creates a reusable User Prefab Library with optional quota-safe persistence.
 *
 * @param {{ storage?: { getItem(key: string): string | null, setItem(key: string, value: string): void, removeItem?(key: string): void } | null, key?: string }} [options]
 */
export function createUserPrefabLibrary({ storage, key = DEFAULT_USER_PREFABS_KEY } = {}) {
  const backingStorage = resolveStorage(storage);
  const storageKey = typeof key === 'string' && key.length > 0 ? key : DEFAULT_USER_PREFABS_KEY;
  /** @type {Map<string, object>} */
  const prefabs = new Map();

  function loadFromStorage() {
    if (!backingStorage) return;
    try {
      const raw = backingStorage.getItem(storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const list = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.prefabs) ? parsed.prefabs : []);
      for (let i = 0; i < list.length; i += 1) {
        const item = list[i];
        if (item && typeof item.id === 'string' && item.id.length > 0 && !validatePrefabRecord(item)) {
          prefabs.set(item.id, cloneValue(item));
        }
      }
    } catch {
      // Degrade silently to in-memory on malformed or unreadable storage
    }
  }

  function persistToStorage() {
    if (!backingStorage) return;
    try {
      const payload = JSON.stringify({
        format: USER_PREFAB_FORMAT,
        version: USER_PREFAB_VERSION,
        prefabs: Array.from(prefabs.values()),
      });
      backingStorage.setItem(storageKey, payload);
    } catch {
      // Quota exceeded or restricted storage: degrade silently to in-memory
    }
  }

  loadFromStorage();

  return {
    /**
     * Captures the selected entity and all of its descendants plus referenced
     * materials and custom meshes into a self-contained reusable User Prefab
     * normalized relative to the root's origin `[0, 0, 0]`.
     *
     * @param {object} worldSpec
     * @param {string} rootEntityId
     * @param {string} [name]
     * @returns {object} Deep clone of the created prefab.
     */
    saveFromSelection(worldSpec, rootEntityId, name) {
      if (!worldSpec || typeof worldSpec !== 'object') {
        throw new TypeError('worldSpec must be an object');
      }
      if (typeof rootEntityId !== 'string' || rootEntityId.trim().length === 0) {
        throw new TypeError('rootEntityId must be a non-empty string');
      }

      const entities = Array.isArray(worldSpec.entities) ? worldSpec.entities : [];
      const materials = Array.isArray(worldSpec.materials) ? worldSpec.materials : [];
      const meshes = Array.isArray(worldSpec.meshes) ? worldSpec.meshes : [];

      const subtree = collectSubtreeEntities(entities, rootEntityId);
      if (subtree.length === 0) {
        throw new Error(`Entity "${rootEntityId}" not found in worldSpec`);
      }

      const rootSrc = subtree[0];
      const rawName = typeof name === 'string' && name.trim().length > 0
        ? name.trim()
        : (typeof rootSrc.name === 'string' && rootSrc.name.trim().length > 0 ? rootSrc.name.trim() : rootSrc.id);
      const cleanName = rawName.slice(0, LIMITS.maxStringLength);

      const neededMatIds = new Set();
      const neededMeshIds = new Set();

      const clonedEntities = subtree.map((ent, index) => {
        const copy = cloneValue(ent);
        if (typeof copy.material === 'string') neededMatIds.add(copy.material);
        if (copy.prim === 'mesh' && typeof copy.mesh === 'string') neededMeshIds.add(copy.mesh);
        if (index === 0) {
          copy.position = [0, 0, 0];
          delete copy.parent;
        }
        return copy;
      });

      const clonedMaterials = materials
        .filter((m) => m && neededMatIds.has(m.id))
        .map((m) => cloneValue(m));

      const clonedMeshes = meshes
        .filter((m) => m && neededMeshIds.has(m.id))
        .map((m) => cloneValue(m));

      const id = makeUniquePrefabId(cleanName, prefabs);
      const record = {
        id,
        name: cleanName,
        rootId: rootSrc.id,
        createdAt: new Date().toISOString(),
        entities: clonedEntities,
        materials: clonedMaterials,
        meshes: clonedMeshes,
      };

      prefabs.set(id, record);
      persistToStorage();
      return cloneValue(record);
    },

    /**
     * Instantiates a saved User Prefab into a cloned `worldSpec` at `position`,
     * remapping all entity IDs and internal `parent` links cleanly, merging any
     * missing materials/meshes, and validating via `validateWorld`.
     *
     * @param {object} worldSpec
     * @param {string} prefabId
     * @param {[number, number, number]} [position=[0, 0, 0]]
     * @returns {{ ok: boolean, worldSpec: object, rootId: string | null, addedIds: string[], errors: string[] }}
     */
    instantiate(worldSpec, prefabId, position = [0, 0, 0]) {
      if (!worldSpec || typeof worldSpec !== 'object') {
        return { ok: false, worldSpec, rootId: null, addedIds: [], errors: ['worldSpec must be an object'] };
      }
      if (!isValidVec3(position)) {
        return {
          ok: false,
          worldSpec: cloneValue(worldSpec),
          rootId: null,
          addedIds: [],
          errors: ['position must be a 3-element array of finite numbers'],
        };
      }

      const prefab = prefabs.get(prefabId);
      if (!prefab) {
        return {
          ok: false,
          worldSpec: cloneValue(worldSpec),
          rootId: null,
          addedIds: [],
          errors: [`Unknown user prefab: "${String(prefabId)}"`],
        };
      }

      const nextWorld = cloneValue(worldSpec);
      if (!Array.isArray(nextWorld.materials)) nextWorld.materials = [];
      if (!Array.isArray(nextWorld.meshes)) nextWorld.meshes = [];
      if (!Array.isArray(nextWorld.entities)) nextWorld.entities = [];

      // Merge missing materials
      const existingMatIds = new Set(nextWorld.materials.map((m) => m.id));
      for (let i = 0; i < prefab.materials.length; i += 1) {
        const mat = prefab.materials[i];
        if (!existingMatIds.has(mat.id)) {
          nextWorld.materials.push(cloneValue(mat));
          existingMatIds.add(mat.id);
        }
      }

      // Merge missing custom meshes
      const existingMeshIds = new Set(nextWorld.meshes.map((m) => m.id));
      for (let i = 0; i < prefab.meshes.length; i += 1) {
        const mesh = prefab.meshes[i];
        if (!existingMeshIds.has(mesh.id)) {
          nextWorld.meshes.push(cloneValue(mesh));
          existingMeshIds.add(mesh.id);
        }
      }

      // Build deterministic non-colliding ID map for the entire subtree
      const existingEntityIds = new Set(nextWorld.entities.map((e) => e.id));
      /** @type {Map<string, string>} */
      const idMap = new Map();
      for (let i = 0; i < prefab.entities.length; i += 1) {
        const src = prefab.entities[i];
        idMap.set(src.id, makeUniqueEntityId(src.id, existingEntityIds));
      }

      /** @type {string[]} */
      const addedIds = [];
      const newRootId = idMap.get(prefab.rootId) || null;

      for (let i = 0; i < prefab.entities.length; i += 1) {
        const src = prefab.entities[i];
        const copy = cloneValue(src);
        const mappedId = idMap.get(src.id);
        copy.id = mappedId;

        if (src.id === prefab.rootId) {
          copy.position = [position[0], position[1], position[2]];
          delete copy.parent;
        } else if (typeof copy.parent === 'string' && idMap.has(copy.parent)) {
          copy.parent = idMap.get(copy.parent);
        } else {
          delete copy.parent;
        }

        nextWorld.entities.push(copy);
        addedIds.push(mappedId);
      }

      const validation = validateWorld(nextWorld);
      return {
        ok: validation.ok,
        worldSpec: nextWorld,
        rootId: newRootId,
        addedIds,
        errors: validation.errors,
      };
    },

    /**
     * Lists all saved User Prefabs as deep clones.
     * @returns {object[]}
     */
    list() {
      return Array.from(prefabs.values()).map((p) => cloneValue(p));
    },

    /**
     * Returns a deep clone of a single prefab by ID, or `null` if not found.
     * @param {string} prefabId
     * @returns {object | null}
     */
    get(prefabId) {
      const found = prefabs.get(prefabId);
      return found ? cloneValue(found) : null;
    },

    /**
     * Renames a saved prefab and persists the change.
     * @param {string} prefabId
     * @param {string} newName
     * @returns {object | null}
     */
    rename(prefabId, newName) {
      const found = prefabs.get(prefabId);
      if (!found) return null;
      if (typeof newName !== 'string' || newName.trim().length === 0) {
        throw new TypeError('newName must be a non-empty string');
      }
      found.name = newName.trim().slice(0, LIMITS.maxStringLength);
      persistToStorage();
      return cloneValue(found);
    },

    /**
     * Removes a prefab by ID.
     * @param {string} prefabId
     * @returns {boolean}
     */
    remove(prefabId) {
      const deleted = prefabs.delete(prefabId);
      if (deleted) persistToStorage();
      return deleted;
    },

    /**
     * Serializes a single prefab to a portable JSON string.
     * @param {string} prefabId
     * @returns {string}
     */
    exportJson(prefabId) {
      const found = prefabs.get(prefabId);
      if (!found) {
        throw new Error(`Unknown user prefab: "${String(prefabId)}"`);
      }
      return JSON.stringify(
        {
          format: USER_PREFAB_FORMAT,
          version: USER_PREFAB_VERSION,
          prefab: cloneValue(found),
        },
        null,
        2,
      );
    },

    /**
     * Imports a prefab from a JSON string created by `exportJson` (or a raw prefab object).
     * Automatically assigns a unique ID if the imported ID already exists in the library.
     *
     * @param {string} jsonStr
     * @returns {object} Deep clone of the imported prefab.
     */
    importJson(jsonStr) {
      if (typeof jsonStr !== 'string' || jsonStr.trim().length === 0) {
        throw new TypeError('jsonStr must be a non-empty JSON string');
      }
      let parsed;
      try {
        parsed = JSON.parse(jsonStr);
      } catch (err) {
        throw new Error(`Invalid prefab JSON: ${err.message}`);
      }

      const rawPrefab = parsed && typeof parsed === 'object' && parsed.prefab && typeof parsed.prefab === 'object'
        ? parsed.prefab
        : parsed;

      const validationErr = validatePrefabRecord(rawPrefab);
      if (validationErr) {
        throw new Error(`Invalid prefab payload: ${validationErr}`);
      }

      const record = cloneValue(rawPrefab);
      record.name = record.name.trim().slice(0, LIMITS.maxStringLength);
      record.materials = Array.isArray(record.materials) ? record.materials : [];
      record.meshes = Array.isArray(record.meshes) ? record.meshes : [];
      if (typeof record.createdAt !== 'string') {
        record.createdAt = new Date().toISOString();
      }

      if (typeof record.id !== 'string' || record.id.trim().length === 0 || prefabs.has(record.id)) {
        record.id = makeUniquePrefabId(record.name, prefabs);
      }

      prefabs.set(record.id, record);
      persistToStorage();
      return cloneValue(record);
    },

    /**
     * Clears all saved prefabs from memory and storage.
     */
    clear() {
      prefabs.clear();
      persistToStorage();
    },
  };
}
