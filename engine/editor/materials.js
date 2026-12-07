/**
 * Pure-function Material Library & CRUD manager for Voidwright v1.0 (`lit | emissive`) worlds.
 * Never mutates the input worldSpec; uses deterministic auto-IDs (deterministic sequential IDs).
 */

import { LIMITS } from '../world/validate.js';

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const VALID_KINDS = new Set(['lit', 'emissive']);

function isValidHex(value) {
  return typeof value === 'string' && HEX_COLOR_RE.test(value);
}

function isValidRoughness(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;
}

function generateUniqueMaterialId(existingIds) {
  let index = 1;
  while (existingIds.has(`mat-${index}`)) {
    index += 1;
  }
  return `mat-${index}`;
}

function countMaterialUsage(worldSpec) {
  const counts = new Map();
  const entities = Array.isArray(worldSpec?.entities) ? worldSpec.entities : [];
  for (let i = 0; i < entities.length; i += 1) {
    const matId = entities[i]?.material;
    if (typeof matId === 'string') {
      counts.set(matId, (counts.get(matId) || 0) + 1);
    }
  }
  return counts;
}

/**
 * Lists all materials in a world along with how many entities reference each.
 *
 * @param {object} worldSpec
 * @returns {Array<{ id: string, kind: 'lit' | 'emissive', color: string, roughness?: number, usageCount: number }>}
 */
export function listMaterials(worldSpec) {
  const materials = Array.isArray(worldSpec?.materials) ? worldSpec.materials : [];
  const usage = countMaterialUsage(worldSpec);
  return materials.map((mat) => ({
    ...mat,
    usageCount: usage.get(mat.id) || 0,
  }));
}

/**
 * Creates a new material in the world specification.
 *
 * @param {object} worldSpec
 * @param {{ id?: string, kind?: 'lit' | 'emissive', color?: string, roughness?: number }} [spec]
 * @returns {{ ok: boolean, worldSpec: object, material?: object, error?: string }}
 */
export function createMaterial(worldSpec, { id, kind = 'lit', color = '#9a63ff', roughness = 0.7 } = {}) {
  if (!worldSpec || typeof worldSpec !== 'object') {
    return { ok: false, worldSpec, error: 'worldSpec must be an object' };
  }
  const existing = Array.isArray(worldSpec.materials) ? worldSpec.materials : [];
  const existingIds = new Set(existing.map((m) => m?.id).filter((v) => typeof v === 'string'));

  let resolvedId;
  if (id === undefined || id === null || id === '') {
    resolvedId = generateUniqueMaterialId(existingIds);
  } else {
    if (typeof id !== 'string' || id.trim().length === 0) {
      return { ok: false, worldSpec, error: 'Material id must be a non-empty string' };
    }
    resolvedId = id.trim();
    if (resolvedId.length > LIMITS.maxStringLength) {
      return { ok: false, worldSpec, error: `Material id exceeds max length (${LIMITS.maxStringLength})` };
    }
    if (existingIds.has(resolvedId)) {
      return { ok: false, worldSpec, error: `Duplicate material id "${resolvedId}"` };
    }
  }

  if (!VALID_KINDS.has(kind)) {
    return { ok: false, worldSpec, error: 'Material kind must be "lit" or "emissive"' };
  }
  if (!isValidHex(color)) {
    return { ok: false, worldSpec, error: 'Material color must be a #rrggbb hex string' };
  }
  if (!isValidRoughness(roughness)) {
    return { ok: false, worldSpec, error: 'Material roughness must be a finite number in [0, 1]' };
  }

  const material = { id: resolvedId, kind, color, roughness };
  const nextWorld = {
    ...worldSpec,
    materials: [...existing, material],
  };
  return { ok: true, worldSpec: nextWorld, material: { ...material } };
}

/**
 * Updates `kind`, `color`, and/or `roughness` on an existing material.
 *
 * @param {object} worldSpec
 * @param {string} matId
 * @param {{ kind?: 'lit' | 'emissive', color?: string, roughness?: number }} patch
 * @returns {{ ok: boolean, worldSpec: object, material?: object, error?: string }}
 */
export function updateMaterial(worldSpec, matId, patch = {}) {
  if (!worldSpec || typeof worldSpec !== 'object' || !Array.isArray(worldSpec.materials)) {
    return { ok: false, worldSpec, error: 'worldSpec.materials must be an array' };
  }
  if (!patch || typeof patch !== 'object') {
    return { ok: false, worldSpec, error: 'patch must be an object' };
  }

  const idx = worldSpec.materials.findIndex((m) => m && m.id === matId);
  if (idx === -1) {
    return { ok: false, worldSpec, error: `Material "${matId}" not found` };
  }

  const current = worldSpec.materials[idx];
  const next = { ...current };

  if (patch.kind !== undefined) {
    if (!VALID_KINDS.has(patch.kind)) {
      return { ok: false, worldSpec, error: 'Material kind must be "lit" or "emissive"' };
    }
    next.kind = patch.kind;
  }

  if (patch.color !== undefined) {
    if (!isValidHex(patch.color)) {
      return { ok: false, worldSpec, error: 'Material color must be a #rrggbb hex string' };
    }
    next.color = patch.color;
  }

  if (patch.roughness !== undefined) {
    if (!isValidRoughness(patch.roughness)) {
      return { ok: false, worldSpec, error: 'Material roughness must be a finite number in [0, 1]' };
    }
    next.roughness = patch.roughness;
  }

  const materials = worldSpec.materials.slice();
  materials[idx] = next;
  return {
    ok: true,
    worldSpec: { ...worldSpec, materials },
    material: { ...next },
  };
}

/**
 * Deletes a material if no entity currently references it.
 *
 * @param {object} worldSpec
 * @param {string} matId
 * @returns {{ ok: boolean, worldSpec: object, error?: string, usageCount?: number }}
 */
export function deleteMaterial(worldSpec, matId) {
  if (!worldSpec || typeof worldSpec !== 'object' || !Array.isArray(worldSpec.materials)) {
    return { ok: false, worldSpec, error: 'worldSpec.materials must be an array' };
  }

  const idx = worldSpec.materials.findIndex((m) => m && m.id === matId);
  if (idx === -1) {
    return { ok: false, worldSpec, error: `Material "${matId}" not found` };
  }

  const usage = countMaterialUsage(worldSpec);
  const usageCount = usage.get(matId) || 0;
  if (usageCount > 0) {
    return {
      ok: false,
      worldSpec,
      usageCount,
      error: `Cannot delete material "${matId}": referenced by ${usageCount} ${usageCount === 1 ? 'entity' : 'entities'}`,
    };
  }

  const materials = worldSpec.materials.filter((m) => !m || m.id !== matId);
  return {
    ok: true,
    worldSpec: { ...worldSpec, materials },
  };
}

/**
 * Assigns an existing material to one or more entities, optionally syncing entity color.
 *
 * @param {object} worldSpec
 * @param {string[] | Set<string>} entityIds
 * @param {string} matId
 * @param {{ syncColor?: boolean }} [options]
 * @returns {{ ok: boolean, worldSpec: object, updatedCount?: number, error?: string }}
 */
export function assignMaterial(worldSpec, entityIds, matId, { syncColor = false } = {}) {
  if (!worldSpec || typeof worldSpec !== 'object' || !Array.isArray(worldSpec.materials)) {
    return { ok: false, worldSpec, error: 'worldSpec.materials must be an array' };
  }
  const mat = worldSpec.materials.find((m) => m && m.id === matId);
  if (!mat) {
    return { ok: false, worldSpec, error: `Material "${matId}" not found` };
  }

  const idSet = entityIds instanceof Set
    ? entityIds
    : Array.isArray(entityIds)
      ? new Set(entityIds)
      : null;

  if (!idSet) {
    return { ok: false, worldSpec, error: 'entityIds must be an array or Set of entity IDs' };
  }

  const entities = Array.isArray(worldSpec.entities) ? worldSpec.entities : [];
  let updatedCount = 0;
  const nextEntities = entities.map((ent) => {
    if (!ent || !idSet.has(ent.id)) return ent;
    updatedCount += 1;
    const updated = { ...ent, material: matId };
    if (syncColor) {
      updated.color = mat.color;
    }
    return updated;
  });

  return {
    ok: true,
    worldSpec: { ...worldSpec, entities: nextEntities },
    updatedCount,
  };
}
