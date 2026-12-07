/**
 * Unified searchable asset and prefab browser catalog for the Voidwright editor.
 * Aggregates built-in primitives, prefabs, world materials, custom meshes,
 * and compiled world presets into a consistent filterable catalog.
 */

import { PREFAB_CATALOG } from './prefabs.js';

const BUILTIN_PRIMITIVES = Object.freeze([
  Object.freeze({
    id: 'prim:sphere',
    name: 'Sphere',
    category: 'primitive',
    subtitle: 'Built-in primitive · subdivided sphere',
    badge: 'PRIM',
    payload: Object.freeze({ type: 'primitive', prim: 'sphere' }),
  }),
  Object.freeze({
    id: 'prim:box',
    name: 'Box',
    category: 'primitive',
    subtitle: 'Built-in primitive · 12 tris',
    badge: 'PRIM',
    payload: Object.freeze({ type: 'primitive', prim: 'box' }),
  }),
  Object.freeze({
    id: 'prim:torus',
    name: 'Torus',
    category: 'primitive',
    subtitle: 'Built-in primitive · 288 tris',
    badge: 'PRIM',
    payload: Object.freeze({ type: 'primitive', prim: 'torus' }),
  }),
  Object.freeze({
    id: 'prim:light',
    name: 'Point Light',
    category: 'primitive',
    subtitle: 'Built-in light emitter',
    badge: 'LIGHT',
    payload: Object.freeze({ type: 'primitive', prim: 'light' }),
  }),
]);

export const WORLD_PRESETS = Object.freeze([
  Object.freeze({
    key: 'home-nebula',
    name: 'Home Nebula',
    subtitle: 'Compiled world preset · worlds/home-nebula.vwld',
    vwldPath: 'worlds/home-nebula.vwld',
    sourcePath: 'worlds/home-nebula.world.json',
  }),
  Object.freeze({
    key: 'golden-horizon',
    name: 'Golden Horizon',
    subtitle: 'Compiled world preset · worlds/golden-horizon.vwld',
    vwldPath: 'worlds/golden-horizon.vwld',
    sourcePath: 'worlds/golden-horizon.world.json',
  }),
  Object.freeze({
    key: 'abyssal-depths',
    name: 'Abyssal Depths',
    subtitle: 'Compiled world preset · worlds/abyssal-depths.vwld',
    vwldPath: 'worlds/abyssal-depths.vwld',
    sourcePath: 'worlds/abyssal-depths.world.json',
  }),
  Object.freeze({
    key: 'nebula-drift',
    name: 'Nebula Drift',
    subtitle: 'Compiled world preset · worlds/nebula-drift.vwld',
    vwldPath: 'worlds/nebula-drift.vwld',
    sourcePath: 'worlds/nebula-drift.world.json',
  }),
]);

/**
 * @typedef {{
 *   id: string,
 *   name: string,
 *   category: 'primitive' | 'prefab' | 'material' | 'mesh' | 'preset',
 *   subtitle: string,
 *   badge: string,
 *   payload: Record<string, unknown>
 * }} AssetCatalogItem
 */

/**
 * Builds the unified editor asset catalog from built-ins and a Voidwright world spec.
 * @param {unknown} [worldSpec]
 * @returns {AssetCatalogItem[]}
 */
export function buildAssetCatalog(worldSpec) {
  /** @type {AssetCatalogItem[]} */
  const catalog = [];

  // 1. Built-in primitives
  for (let i = 0; i < BUILTIN_PRIMITIVES.length; i += 1) {
    const item = BUILTIN_PRIMITIVES[i];
    catalog.push({
      id: item.id,
      name: item.name,
      category: item.category,
      subtitle: item.subtitle,
      badge: item.badge,
      payload: { ...item.payload },
    });
  }

  // 2. Built-in prefabs from PREFAB_CATALOG
  const prefabEntries = Object.values(PREFAB_CATALOG);
  for (let i = 0; i < prefabEntries.length; i += 1) {
    const spec = prefabEntries[i];
    catalog.push({
      id: `prefab:${spec.key}`,
      name: spec.label,
      category: 'prefab',
      subtitle: `${spec.prim} · ${spec.kind} · ${spec.color}`,
      badge: 'PREFAB',
      payload: {
        type: 'prefab',
        prefabKey: spec.key,
        prim: spec.prim,
        kind: spec.kind,
        color: spec.color,
        scale: [...spec.scale],
      },
    });
  }

  const specObj = worldSpec && typeof worldSpec === 'object' && !Array.isArray(worldSpec) ? worldSpec : {};

  // 3. Materials from worldSpec.materials
  const materials = Array.isArray(specObj.materials) ? specObj.materials : [];
  for (let i = 0; i < materials.length; i += 1) {
    const mat = materials[i];
    if (!mat || typeof mat !== 'object' || typeof mat.id !== 'string' || mat.id.length === 0) continue;
    const kind = typeof mat.kind === 'string' ? mat.kind : 'lit';
    const color = typeof mat.color === 'string' ? mat.color : '#ffffff';
    const roughStr = typeof mat.roughness === 'number' && Number.isFinite(mat.roughness)
      ? ` · roughness ${mat.roughness}`
      : '';
    catalog.push({
      id: `material:${mat.id}`,
      name: mat.id,
      category: 'material',
      subtitle: `${kind} · ${color}${roughStr}`,
      badge: kind.toUpperCase(),
      payload: {
        type: 'material',
        materialId: mat.id,
        kind,
        color,
        roughness: mat.roughness,
      },
    });
  }

  // 4. Custom meshes from worldSpec.meshes
  const meshes = Array.isArray(specObj.meshes) ? specObj.meshes : [];
  for (let i = 0; i < meshes.length; i += 1) {
    const mesh = meshes[i];
    if (!mesh || typeof mesh !== 'object' || typeof mesh.id !== 'string' || mesh.id.length === 0) continue;
    const vertices = Array.isArray(mesh.positions) ? Math.floor(mesh.positions.length / 3) : 0;
    const triangles = Array.isArray(mesh.indices) ? Math.floor(mesh.indices.length / 3) : 0;
    catalog.push({
      id: `mesh:${mesh.id}`,
      name: mesh.id,
      category: 'mesh',
      subtitle: `${triangles} tris · ${vertices} verts`,
      badge: 'MESH',
      payload: {
        type: 'mesh',
        meshId: mesh.id,
        triangles,
        vertices,
      },
    });
  }

  // 5. Compiled world presets
  for (let i = 0; i < WORLD_PRESETS.length; i += 1) {
    const preset = WORLD_PRESETS[i];
    catalog.push({
      id: `preset:${preset.key}`,
      name: preset.name,
      category: 'preset',
      subtitle: preset.subtitle,
      badge: 'PRESET',
      payload: {
        type: 'preset',
        presetKey: preset.key,
        vwldPath: preset.vwldPath,
        sourcePath: preset.sourcePath,
      },
    });
  }

  return catalog;
}

/**
 * Filters an asset catalog by category and free-text search string.
 * @param {AssetCatalogItem[]} catalog
 * @param {{ category?: string, search?: string }} [options]
 * @returns {AssetCatalogItem[]}
 */
export function filterAssets(catalog, { category = 'all', search = '' } = {}) {
  if (!Array.isArray(catalog)) return [];
  const catFilter = typeof category === 'string' ? category.trim().toLowerCase() : 'all';
  const needle = typeof search === 'string' ? search.trim().toLowerCase() : '';

  return catalog.filter((item) => {
    if (!item || typeof item !== 'object') return false;
    if (catFilter !== 'all' && catFilter.length > 0 && String(item.category).toLowerCase() !== catFilter) {
      return false;
    }
    if (needle.length > 0) {
      const hay = `${item.id} ${item.name} ${item.subtitle} ${item.badge} ${item.category}`.toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    return true;
  });
}
