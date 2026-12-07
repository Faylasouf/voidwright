/**
 * @fileoverview Editor Texture Library Manager combining built-in procedural textures
 * with user-uploaded data-URI textures, material assignment, and in-use deletion protection.
 */

import { LIMITS } from '../world/validate.js';

const DATA_IMAGE_URI_RE = /^data:(image\/[a-zA-Z0-9.+-]+)(?:;[^,]*)?,[\s\S]+$/;
const MIME_IMAGE_RE = /^image\/[a-zA-Z0-9.+-]+$/;

/**
 * Built-in procedural textures available in every Voidwright scene.
 * @type {readonly Array<{ id: string, name: string, source: 'procedural', mimeType: string, description: string }>}
 */
export const PROCEDURAL_TEXTURES = Object.freeze([
  Object.freeze({
    id: 'proc:checker',
    name: 'Checkerboard',
    source: 'procedural',
    mimeType: 'image/x-voidwright-procedural',
    description: 'High-contrast UV alignment checkerboard',
  }),
  Object.freeze({
    id: 'proc:grid',
    name: 'Grid',
    source: 'procedural',
    mimeType: 'image/x-voidwright-procedural',
    description: 'Technical blueprint coordinate grid',
  }),
  Object.freeze({
    id: 'proc:noise',
    name: 'Noise',
    source: 'procedural',
    mimeType: 'image/x-voidwright-procedural',
    description: 'Deterministic procedural value noise',
  }),
  Object.freeze({
    id: 'proc:metal',
    name: 'Brushed Metal',
    source: 'procedural',
    mimeType: 'image/x-voidwright-procedural',
    description: 'Anisotropic brushed metallic hull surface',
  }),
  Object.freeze({
    id: 'proc:brick',
    name: 'Brick',
    source: 'procedural',
    mimeType: 'image/x-voidwright-procedural',
    description: 'Staggered masonry block pattern',
  }),
]);

const PROCEDURAL_ID_SET = new Set(PROCEDURAL_TEXTURES.map((tex) => tex.id));

function countTextureUsage(worldSpec) {
  const counts = new Map();
  const materials = Array.isArray(worldSpec?.materials) ? worldSpec.materials : [];
  for (let i = 0; i < materials.length; i += 1) {
    const texId = materials[i]?.texture;
    if (typeof texId === 'string' && texId.length > 0) {
      counts.set(texId, (counts.get(texId) || 0) + 1);
    }
  }
  return counts;
}

function generateUniqueTextureId(existingIds) {
  let index = 1;
  while (existingIds.has(`tex-${index}`)) {
    index += 1;
  }
  return `tex-${index}`;
}

function isValidTiling(tiling) {
  return Array.isArray(tiling)
    && tiling.length === 2
    && typeof tiling[0] === 'number'
    && typeof tiling[1] === 'number'
    && Number.isFinite(tiling[0])
    && Number.isFinite(tiling[1])
    && tiling[0] > 0
    && tiling[1] > 0;
}

/**
 * Builds the combined texture catalog of built-in procedural textures and
 * any imported/uploaded `worldSpec.textures` entries, annotated with material `usageCount`.
 *
 * @param {object} worldSpec
 * @returns {Array<{
 *   id: string,
 *   name: string,
 *   source: 'procedural' | 'uploaded',
 *   mimeType: string,
 *   dataUri?: string,
 *   description?: string,
 *   usageCount: number,
 * }>}
 */
export function buildTextureCatalog(worldSpec) {
  const usage = countTextureUsage(worldSpec);
  const catalog = PROCEDURAL_TEXTURES.map((tex) => ({
    ...tex,
    usageCount: usage.get(tex.id) || 0,
  }));

  const uploaded = Array.isArray(worldSpec?.textures) ? worldSpec.textures : [];
  for (let i = 0; i < uploaded.length; i += 1) {
    const entry = uploaded[i];
    if (!entry || typeof entry !== 'object' || typeof entry.id !== 'string') continue;
    if (PROCEDURAL_ID_SET.has(entry.id)) continue;
    catalog.push({
      ...entry,
      source: entry.source || 'uploaded',
      usageCount: usage.get(entry.id) || 0,
    });
  }

  return catalog;
}

/**
 * Adds a validated uploaded `data:image/` texture entry to `worldSpec.textures`.
 * Never mutates the input worldSpec.
 *
 * @param {object} worldSpec
 * @param {{ id?: string, name?: string, mimeType?: string, dataUri: string }} spec
 * @returns {{ ok: boolean, worldSpec: object, textureId: string | null, error: string | null }}
 */
export function addUploadedTexture(worldSpec, { id, name, mimeType, dataUri } = {}) {
  if (!worldSpec || typeof worldSpec !== 'object') {
    return { ok: false, worldSpec, textureId: null, error: 'worldSpec must be an object' };
  }
  if (typeof dataUri !== 'string') {
    return { ok: false, worldSpec, textureId: null, error: 'dataUri must be a data:image/ URI string' };
  }
  const match = DATA_IMAGE_URI_RE.exec(dataUri.trim());
  if (!match) {
    return { ok: false, worldSpec, textureId: null, error: 'dataUri must be a valid data:image/ URI' };
  }

  const uriMime = match[1].toLowerCase();
  const resolvedMime = mimeType !== undefined && mimeType !== null && mimeType !== ''
    ? String(mimeType).trim().toLowerCase()
    : uriMime;

  if (!MIME_IMAGE_RE.test(resolvedMime)) {
    return { ok: false, worldSpec, textureId: null, error: 'mimeType must be a valid image/* MIME type' };
  }

  const existing = Array.isArray(worldSpec.textures) ? worldSpec.textures : [];
  const existingIds = new Set(existing.map((t) => t?.id).filter((v) => typeof v === 'string'));

  let resolvedId;
  if (id === undefined || id === null || id === '') {
    resolvedId = generateUniqueTextureId(existingIds);
  } else {
    if (typeof id !== 'string' || id.trim().length === 0) {
      return { ok: false, worldSpec, textureId: null, error: 'Texture id must be a non-empty string' };
    }
    resolvedId = id.trim();
    if (resolvedId.length > LIMITS.maxStringLength) {
      return {
        ok: false,
        worldSpec,
        textureId: null,
        error: `Texture id exceeds max length (${LIMITS.maxStringLength})`,
      };
    }
    if (resolvedId.startsWith('proc:') || PROCEDURAL_ID_SET.has(resolvedId)) {
      return {
        ok: false,
        worldSpec,
        textureId: null,
        error: `Texture id "${resolvedId}" is reserved for built-in procedural textures`,
      };
    }
    if (existingIds.has(resolvedId)) {
      return {
        ok: false,
        worldSpec,
        textureId: null,
        error: `Duplicate texture id "${resolvedId}"`,
      };
    }
  }

  const resolvedName = typeof name === 'string' && name.trim().length > 0
    ? name.trim().slice(0, LIMITS.maxStringLength)
    : resolvedId;

  const entry = {
    id: resolvedId,
    name: resolvedName,
    source: 'uploaded',
    mimeType: resolvedMime,
    dataUri: dataUri.trim(),
  };

  const nextWorld = structuredClone(worldSpec);
  if (!Array.isArray(nextWorld.textures)) nextWorld.textures = [];
  nextWorld.textures.push(entry);

  return { ok: true, worldSpec: nextWorld, textureId: resolvedId, error: null };
}

/**
 * Assigns a catalog texture (procedural or uploaded) to a material with UV tiling,
 * or clears the material's texture when `textureId` is `null`.
 *
 * @param {object} worldSpec
 * @param {string} matId
 * @param {string | null} textureId
 * @param {{ tiling?: [number, number] }} [options]
 * @returns {{ ok: boolean, worldSpec: object, material?: object, error?: string }}
 */
export function assignTextureToMaterial(worldSpec, matId, textureId, { tiling = [1, 1] } = {}) {
  if (!worldSpec || typeof worldSpec !== 'object' || !Array.isArray(worldSpec.materials)) {
    return { ok: false, worldSpec, error: 'worldSpec.materials must be an array' };
  }
  const idx = worldSpec.materials.findIndex((m) => m && m.id === matId);
  if (idx === -1) {
    return { ok: false, worldSpec, error: `Material "${matId}" not found` };
  }

  const nextWorld = structuredClone(worldSpec);
  const mat = nextWorld.materials[idx];

  if (textureId === null || textureId === '') {
    delete mat.texture;
    delete mat.textureTiling;
    return { ok: true, worldSpec: nextWorld, material: { ...mat } };
  }

  if (typeof textureId !== 'string') {
    return { ok: false, worldSpec, error: 'textureId must be a string or null' };
  }

  const catalog = buildTextureCatalog(worldSpec);
  const exists = catalog.some((entry) => entry.id === textureId);
  if (!exists) {
    return { ok: false, worldSpec, error: `Texture "${textureId}" not found in catalog` };
  }

  if (!isValidTiling(tiling)) {
    return { ok: false, worldSpec, error: 'tiling must be a 2-element array of positive finite numbers' };
  }

  mat.texture = textureId;
  mat.textureTiling = [tiling[0], tiling[1]];

  return { ok: true, worldSpec: nextWorld, material: { ...mat } };
}

/**
 * Removes an uploaded texture from `worldSpec.textures`.
 * Blocks deletion if the texture is a built-in procedural texture or is still referenced by any material.
 *
 * @param {object} worldSpec
 * @param {string} textureId
 * @returns {{ ok: boolean, worldSpec: object, textureId?: string, usageCount?: number, error?: string }}
 */
export function removeTexture(worldSpec, textureId) {
  if (!worldSpec || typeof worldSpec !== 'object') {
    return { ok: false, worldSpec, error: 'worldSpec must be an object' };
  }
  if (PROCEDURAL_ID_SET.has(textureId)) {
    return {
      ok: false,
      worldSpec,
      error: `Cannot delete built-in procedural texture "${textureId}"`,
    };
  }
  const existing = Array.isArray(worldSpec.textures) ? worldSpec.textures : [];
  const idx = existing.findIndex((t) => t && t.id === textureId);
  if (idx === -1) {
    return { ok: false, worldSpec, error: `Texture "${textureId}" not found` };
  }

  const usage = countTextureUsage(worldSpec);
  const usageCount = usage.get(textureId) || 0;
  if (usageCount > 0) {
    return {
      ok: false,
      worldSpec,
      usageCount,
      error: `Cannot delete texture "${textureId}": referenced by ${usageCount} ${usageCount === 1 ? 'material' : 'materials'}`,
    };
  }

  const nextWorld = structuredClone(worldSpec);
  nextWorld.textures = nextWorld.textures.filter((t) => !t || t.id !== textureId);
  return { ok: true, worldSpec: nextWorld, textureId };
}
