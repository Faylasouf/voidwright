/**
 * Zero-freeze state utilities for Voidwright editor snapshots and diffing.
 * Separates heavy binary/geometry arrays (`meshes`, `textures`, `audioClips`)
 * from lightweight scene metadata so cloning, history, and diff checks run in O(1)
 * with respect to vertex/texture payload size.
 *
 * Pure ES module, zero dependencies, Node-runnable.
 */

export const HEAVY_ASSET_KEYS = Object.freeze(['meshes', 'textures', 'audioClips']);

const TRANSFORM_KEYS = new Set(['position', 'rotation', 'scale']);
const MATERIAL_ENTITY_KEYS = new Set(['material', 'color']);
const STRUCTURAL_TOP_KEYS = new Set([
  'format',
  'version',
  'sky',
  'stars',
  'lighting',
  'shadows',
  'meshes',
  'textures',
  'audioClips',
]);

/**
 * Deep-clones plain JSON-compatible lightweight values (objects, arrays, primitives).
 * @template T
 * @param {T} value
 * @returns {T}
 */
function deepCloneLight(value) {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    const len = value.length;
    const out = new Array(len);
    for (let i = 0; i < len; i += 1) {
      out[i] = deepCloneLight(value[i]);
    }
    return /** @type {T} */ (out);
  }
  if (ArrayBuffer.isView(value)) {
    // Preserve typed arrays without mutating source
    const Ctor = /** @type {any} */ (value.constructor);
    return new Ctor(value);
  }
  const out = {};
  const keys = Object.keys(value);
  for (let i = 0; i < keys.length; i += 1) {
    const k = keys[i];
    out[k] = deepCloneLight(/** @type {any} */ (value)[k]);
  }
  return /** @type {T} */ (out);
}

/**
 * Deep structural equality for lightweight JSON-like values.
 * @param {unknown} a
 * @param {unknown} b
 * @returns {boolean}
 */
function deepEqualLight(a, b) {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') {
    return Number.isNaN(a) && Number.isNaN(b);
  }
  const aArr = Array.isArray(a);
  const bArr = Array.isArray(b);
  if (aArr !== bArr) return false;
  if (aArr) {
    const arrA = /** @type {unknown[]} */ (a);
    const arrB = /** @type {unknown[]} */ (b);
    if (arrA.length !== arrB.length) return false;
    for (let i = 0; i < arrA.length; i += 1) {
      if (!deepEqualLight(arrA[i], arrB[i])) return false;
    }
    return true;
  }
  const objA = /** @type {Record<string, unknown>} */ (a);
  const objB = /** @type {Record<string, unknown>} */ (b);
  const keysA = Object.keys(objA);
  const keysB = Object.keys(objB);
  let countA = 0;
  for (let i = 0; i < keysA.length; i += 1) {
    if (objA[keysA[i]] !== undefined) countA += 1;
  }
  let countB = 0;
  for (let i = 0; i < keysB.length; i += 1) {
    if (objB[keysB[i]] !== undefined) countB += 1;
  }
  if (countA !== countB) return false;
  for (let i = 0; i < keysA.length; i += 1) {
    const k = keysA[i];
    const va = objA[k];
    if (va === undefined) continue;
    if (!Object.prototype.hasOwnProperty.call(objB, k) || objB[k] === undefined) return false;
    if (!deepEqualLight(va, objB[k])) return false;
  }
  return true;
}

/**
 * Fast O(1)-when-shared reference check for heavy asset arrays (`meshes`, `textures`, `audioClips`).
 * Never inspects vertex/index buffers or base64 payloads.
 * @param {unknown} prevArr
 * @param {unknown} nextArr
 * @returns {boolean} True if arrays are equivalent by reference/elements.
 */
function heavyAssetArraysEqual(prevArr, nextArr) {
  if (prevArr === nextArr) return true;
  if (!Array.isArray(prevArr) || !Array.isArray(nextArr)) return false;
  if (prevArr.length !== nextArr.length) return false;
  for (let i = 0; i < prevArr.length; i += 1) {
    if (prevArr[i] !== nextArr[i]) return false;
  }
  return true;
}

/**
 * Shallow-clones a worldSpec's lightweight top-level fields (`meta`, `sky`, `stars`,
 * `lighting`, `shadows`, `materials`, `entities`, etc.) while stripping heavy asset
 * arrays (`meshes`, `textures`, `audioClips`) out by reference without deep-cloning them.
 *
 * @param {Record<string, any> | null | undefined} worldSpec
 * @returns {{
 *   lightSpec: Record<string, any> | null | undefined,
 *   assets: {
 *     meshes: any[] | undefined,
 *     textures: any[] | undefined,
 *     audioClips: any[] | undefined,
 *   }
 * }}
 */
export function stripHeavyAssets(worldSpec) {
  if (!worldSpec || typeof worldSpec !== 'object' || Array.isArray(worldSpec)) {
    return {
      lightSpec: worldSpec,
      assets: { meshes: undefined, textures: undefined, audioClips: undefined },
    };
  }

  /** @type {Record<string, any>} */
  const lightSpec = {};
  const keys = Object.keys(worldSpec);
  for (let i = 0; i < keys.length; i += 1) {
    const k = keys[i];
    if (k === 'meshes' || k === 'textures' || k === 'audioClips') continue;
    const val = worldSpec[k];
    if (Array.isArray(val)) {
      lightSpec[k] = val.slice();
    } else if (val && typeof val === 'object') {
      lightSpec[k] = { ...val };
    } else {
      lightSpec[k] = val;
    }
  }

  return {
    lightSpec,
    assets: {
      meshes: worldSpec.meshes,
      textures: worldSpec.textures,
      audioClips: worldSpec.audioClips,
    },
  };
}

/**
 * Re-attaches `meshes`, `textures`, and `audioClips` to a stripped `lightSpec` by
 * reference in O(1) without mutating either input.
 *
 * @param {Record<string, any> | null | undefined} lightSpec
 * @param {{ meshes?: any[], textures?: any[], audioClips?: any[] } | null | undefined} assets
 * @returns {Record<string, any> | null | undefined}
 */
export function rehydrateWorldSpec(lightSpec, assets) {
  if (!lightSpec || typeof lightSpec !== 'object' || Array.isArray(lightSpec)) {
    return lightSpec;
  }
  /** @type {Record<string, any>} */
  const hydrated = { ...lightSpec };
  if (assets && typeof assets === 'object') {
    if (assets.meshes !== undefined) hydrated.meshes = assets.meshes;
    if (assets.textures !== undefined) hydrated.textures = assets.textures;
    if (assets.audioClips !== undefined) hydrated.audioClips = assets.audioClips;
  }
  return hydrated;
}

/**
 * Deep-clones ONLY the lightweight parts of a `worldSpec` (`meta`, `sky`, `stars`,
 * `lighting`, `shadows`, `materials`, `entities`, and other non-heavy keys) while
 * sharing immutable `meshes`, `textures`, and `audioClips` array references in O(1).
 *
 * @template {Record<string, any>} T
 * @param {T} worldSpec
 * @returns {T}
 */
export function cloneLightSpec(worldSpec) {
  if (!worldSpec || typeof worldSpec !== 'object' || Array.isArray(worldSpec)) {
    return worldSpec;
  }
  /** @type {Record<string, any>} */
  const cloned = {};
  const keys = Object.keys(worldSpec);
  for (let i = 0; i < keys.length; i += 1) {
    const k = keys[i];
    if (k === 'meshes' || k === 'textures' || k === 'audioClips') {
      cloned[k] = worldSpec[k];
    } else {
      cloned[k] = deepCloneLight(worldSpec[k]);
    }
  }
  return /** @type {T} */ (cloned);
}

/**
 * Classifies the minimal change category between two world specs so the renderer
 * can choose between an instant O(1) live update vs. a full GPU rebuild.
 *
 * Precedence (lowest to highest cost):
 * - `'none'`       : No render-affecting differences detected.
 * - `'transform'`  : Only entity `position`, `rotation`, and/or `scale` changed.
 * - `'material'`   : Material definitions or entity `material`/`color` bindings changed
 *                    (optionally along with transforms), with no structural changes.
 * - `'structural'` : Entities added/removed/reordered, geometry/prim/mesh/parent/light/
 *                    behaviour changed, or `sky`/`stars`/`lighting`/`shadows`/heavy assets changed.
 *
 * @param {Record<string, any> | null | undefined} prevSpec
 * @param {Record<string, any> | null | undefined} nextSpec
 * @returns {'none' | 'transform' | 'material' | 'structural'}
 */
export function classifyWorldDiff(prevSpec, nextSpec) {
  if (prevSpec === nextSpec) return 'none';
  if (
    !prevSpec ||
    !nextSpec ||
    typeof prevSpec !== 'object' ||
    typeof nextSpec !== 'object' ||
    Array.isArray(prevSpec) ||
    Array.isArray(nextSpec)
  ) {
    return 'structural';
  }

  // 1. O(1) heavy asset reference checks
  if (!heavyAssetArraysEqual(prevSpec.meshes, nextSpec.meshes)) return 'structural';
  if (!heavyAssetArraysEqual(prevSpec.textures, nextSpec.textures)) return 'structural';
  if (!heavyAssetArraysEqual(prevSpec.audioClips, nextSpec.audioClips)) return 'structural';

  // 2. Structural top-level fields
  for (const key of STRUCTURAL_TOP_KEYS) {
    if (key === 'meshes' || key === 'textures' || key === 'audioClips') continue;
    if (!deepEqualLight(prevSpec[key], nextSpec[key])) return 'structural';
  }

  // Check any extra custom top-level keys (excluding meta, materials, entities)
  const allTopKeys = new Set([...Object.keys(prevSpec), ...Object.keys(nextSpec)]);
  for (const key of allTopKeys) {
    if (
      STRUCTURAL_TOP_KEYS.has(key) ||
      key === 'materials' ||
      key === 'entities' ||
      key === 'meta'
    ) {
      continue;
    }
    if (!deepEqualLight(prevSpec[key], nextSpec[key])) return 'structural';
  }

  // 3. Entity list structural comparison
  const prevEntities = Array.isArray(prevSpec.entities) ? prevSpec.entities : [];
  const nextEntities = Array.isArray(nextSpec.entities) ? nextSpec.entities : [];
  if (prevEntities.length !== nextEntities.length) return 'structural';

  let hasTransformChange = false;
  let hasMaterialChange = false;

  for (let i = 0; i < prevEntities.length; i += 1) {
    const pe = prevEntities[i];
    const ne = nextEntities[i];
    if (pe === ne) continue;
    if (!pe || !ne || typeof pe !== 'object' || typeof ne !== 'object') return 'structural';
    if (pe.id !== ne.id) return 'structural';

    const entKeys = new Set([...Object.keys(pe), ...Object.keys(ne)]);
    for (const k of entKeys) {
      if (deepEqualLight(pe[k], ne[k])) continue;
      if (TRANSFORM_KEYS.has(k)) {
        hasTransformChange = true;
      } else if (MATERIAL_ENTITY_KEYS.has(k)) {
        hasMaterialChange = true;
      } else {
        return 'structural';
      }
    }
  }

  // 4. Materials array check
  if (!deepEqualLight(prevSpec.materials, nextSpec.materials)) {
    hasMaterialChange = true;
  }

  if (hasMaterialChange) return 'material';
  if (hasTransformChange) return 'transform';
  return 'none';
}
