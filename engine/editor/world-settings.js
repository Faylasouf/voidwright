/**
 * Pure-function mutators for Voidwright world settings (meta, sky, stars, lighting).
 * Every mutator validates the resulting world via `validateWorld` and never mutates the input.
 */

import { LIMITS, validateWorld } from '../world/validate.js';

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function isValidHex(value) {
  return typeof value === 'string' && HEX_COLOR_RE.test(value);
}

function isFiniteNum(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function cloneWorld(worldSpec) {
  return structuredClone(worldSpec);
}

function finalizeWorldMutation(originalWorld, candidateWorld, preErrors) {
  if (preErrors.length > 0) {
    return { ok: false, worldSpec: originalWorld, errors: preErrors };
  }
  const validation = validateWorld(candidateWorld);
  if (!validation.ok) {
    return { ok: false, worldSpec: originalWorld, errors: validation.errors };
  }
  return { ok: true, worldSpec: candidateWorld, errors: [] };
}

/**
 * Updates `worldSpec.meta` (`name`, `description`, `author`).
 * Trims strings and enforces the 128-character cap on `description`.
 *
 * @param {object} worldSpec
 * @param {{ name?: string, description?: string, author?: string }} patch
 * @returns {{ ok: boolean, worldSpec: object, errors: string[] }}
 */
export function updateWorldMeta(worldSpec, patch = {}) {
  if (!worldSpec || typeof worldSpec !== 'object') {
    return { ok: false, worldSpec, errors: ['worldSpec must be an object'] };
  }
  if (!patch || typeof patch !== 'object') {
    return { ok: false, worldSpec, errors: ['meta patch must be an object'] };
  }

  const errors = [];
  const next = cloneWorld(worldSpec);
  next.meta = next.meta && typeof next.meta === 'object' && !Array.isArray(next.meta)
    ? { ...next.meta }
    : {};

  if (patch.name !== undefined) {
    if (typeof patch.name !== 'string') {
      errors.push('meta.name must be a string');
    } else {
      next.meta.name = patch.name.trim();
    }
  }

  if (patch.author !== undefined) {
    if (typeof patch.author !== 'string') {
      errors.push('meta.author must be a string');
    } else {
      next.meta.author = patch.author.trim();
    }
  }

  if (patch.description !== undefined) {
    if (typeof patch.description !== 'string') {
      errors.push('meta.description must be a string');
    } else {
      next.meta.description = patch.description.trim().slice(0, LIMITS.maxStringLength);
    }
  }

  return finalizeWorldMutation(worldSpec, next, errors);
}

/**
 * Updates `worldSpec.sky` (`seed`, `baseColor`, and optional `nebula` settings).
 *
 * @param {object} worldSpec
 * @param {{ seed?: number, baseColor?: string, nebula?: { colors?: string[], density?: number, scale?: number } }} patch
 * @returns {{ ok: boolean, worldSpec: object, errors: string[] }}
 */
export function updateWorldSky(worldSpec, patch = {}) {
  if (!worldSpec || typeof worldSpec !== 'object') {
    return { ok: false, worldSpec, errors: ['worldSpec must be an object'] };
  }
  if (!patch || typeof patch !== 'object') {
    return { ok: false, worldSpec, errors: ['sky patch must be an object'] };
  }

  const errors = [];
  const next = cloneWorld(worldSpec);
  next.sky = next.sky && typeof next.sky === 'object' ? { ...next.sky } : {};

  if (patch.seed !== undefined) {
    if (!isFiniteNum(patch.seed)) errors.push('sky.seed must be a finite number');
    else next.sky.seed = patch.seed;
  }

  if (patch.baseColor !== undefined) {
    if (!isValidHex(patch.baseColor)) errors.push('sky.baseColor must be a #rrggbb hex colour');
    else next.sky.baseColor = patch.baseColor;
  }

  if (patch.nebula !== undefined) {
    if (!patch.nebula || typeof patch.nebula !== 'object' || Array.isArray(patch.nebula)) {
      errors.push('sky.nebula must be an object');
    } else {
      const prevNeb = next.sky.nebula && typeof next.sky.nebula === 'object' ? { ...next.sky.nebula } : {};
      if (patch.nebula.colors !== undefined) {
        if (!Array.isArray(patch.nebula.colors) || patch.nebula.colors.length === 0) {
          errors.push('sky.nebula.colors must be a non-empty array');
        } else {
          for (let i = 0; i < patch.nebula.colors.length; i += 1) {
            if (!isValidHex(patch.nebula.colors[i])) {
              errors.push(`sky.nebula.colors[${i}] must be a #rrggbb hex colour`);
            }
          }
          prevNeb.colors = patch.nebula.colors.slice();
        }
      }
      if (patch.nebula.density !== undefined) {
        if (!isFiniteNum(patch.nebula.density) || patch.nebula.density < 0) {
          errors.push('sky.nebula.density must be a non-negative finite number');
        } else {
          prevNeb.density = patch.nebula.density;
        }
      }
      if (patch.nebula.scale !== undefined) {
        if (!isFiniteNum(patch.nebula.scale) || patch.nebula.scale <= 0) {
          errors.push('sky.nebula.scale must be a positive finite number');
        } else {
          prevNeb.scale = patch.nebula.scale;
        }
      }
      next.sky.nebula = prevNeb;
    }
  }

  return finalizeWorldMutation(worldSpec, next, errors);
}

/**
 * Updates `worldSpec.stars` (`count`, `seed`, `size`/`baseSize`, `minRadius`, `maxRadius`, `palette`).
 * Clamps `count` into `0..20000` (`LIMITS.maxStars`).
 *
 * @param {object} worldSpec
 * @param {{ count?: number, seed?: number, size?: number, baseSize?: number, minRadius?: number, maxRadius?: number, palette?: string[] }} patch
 * @returns {{ ok: boolean, worldSpec: object, errors: string[] }}
 */
export function updateWorldStars(worldSpec, patch = {}) {
  if (!worldSpec || typeof worldSpec !== 'object') {
    return { ok: false, worldSpec, errors: ['worldSpec must be an object'] };
  }
  if (!patch || typeof patch !== 'object') {
    return { ok: false, worldSpec, errors: ['stars patch must be an object'] };
  }

  const errors = [];
  const next = cloneWorld(worldSpec);
  next.stars = next.stars && typeof next.stars === 'object' ? { ...next.stars } : {};

  if (patch.count !== undefined) {
    if (!isFiniteNum(patch.count)) {
      errors.push('stars.count must be a finite number');
    } else {
      const clamped = Math.max(0, Math.min(LIMITS.maxStars, Math.round(patch.count)));
      next.stars.count = clamped;
    }
  }

  if (patch.seed !== undefined) {
    if (!isFiniteNum(patch.seed)) errors.push('stars.seed must be a finite number');
    else next.stars.seed = patch.seed;
  }

  if (patch.size !== undefined) {
    if (!isFiniteNum(patch.size) || patch.size <= 0) {
      errors.push('stars.size must be a positive finite number');
    } else {
      next.stars.size = patch.size;
    }
  }

  if (patch.baseSize !== undefined) {
    if (!isFiniteNum(patch.baseSize) || patch.baseSize <= 0) {
      errors.push('stars.baseSize must be a positive finite number');
    } else {
      if (patch.size === undefined) next.stars.size = patch.baseSize;
      next.stars.baseSize = patch.baseSize;
    }
  }

  if (patch.minRadius !== undefined) {
    if (!isFiniteNum(patch.minRadius) || patch.minRadius <= 0) {
      errors.push('stars.minRadius must be a positive finite number');
    } else {
      next.stars.minRadius = patch.minRadius;
    }
  }

  if (patch.maxRadius !== undefined) {
    if (!isFiniteNum(patch.maxRadius) || patch.maxRadius <= 0) {
      errors.push('stars.maxRadius must be a positive finite number');
    } else {
      next.stars.maxRadius = patch.maxRadius;
    }
  }

  if (patch.palette !== undefined) {
    if (!Array.isArray(patch.palette) || patch.palette.length === 0) {
      errors.push('stars.palette must be a non-empty array');
    } else {
      for (let i = 0; i < patch.palette.length; i += 1) {
        if (!isValidHex(patch.palette[i])) {
          errors.push(`stars.palette[${i}] must be a #rrggbb hex colour`);
        }
      }
      next.stars.palette = patch.palette.slice();
    }
  }

  return finalizeWorldMutation(worldSpec, next, errors);
}

/**
 * Updates `worldSpec.lighting` (validates ambient & rim hex colours and optional intensities).
 *
 * @param {object} worldSpec
 * @param {{ ambientColor?: string, rimColor?: string, ambient?: string, rim?: string, ambientIntensity?: number, rimIntensity?: number }} patch
 * @returns {{ ok: boolean, worldSpec: object, errors: string[] }}
 */
export function updateWorldLighting(worldSpec, patch = {}) {
  if (!worldSpec || typeof worldSpec !== 'object') {
    return { ok: false, worldSpec, errors: ['worldSpec must be an object'] };
  }
  if (!patch || typeof patch !== 'object') {
    return { ok: false, worldSpec, errors: ['lighting patch must be an object'] };
  }

  const errors = [];
  const next = cloneWorld(worldSpec);
  next.lighting = next.lighting && typeof next.lighting === 'object' && !Array.isArray(next.lighting)
    ? { ...next.lighting }
    : {};

  const colorKeys = ['ambientColor', 'rimColor', 'ambient', 'rim'];
  for (let i = 0; i < colorKeys.length; i += 1) {
    const key = colorKeys[i];
    if (patch[key] !== undefined) {
      if (!isValidHex(patch[key])) {
        errors.push(`lighting.${key} must be a #rrggbb hex colour`);
      } else {
        next.lighting[key] = patch[key];
      }
    }
  }

  const intensityKeys = ['ambientIntensity', 'rimIntensity'];
  for (let i = 0; i < intensityKeys.length; i += 1) {
    const key = intensityKeys[i];
    if (patch[key] !== undefined) {
      if (!isFiniteNum(patch[key]) || patch[key] < 0) {
        errors.push(`lighting.${key} must be a non-negative finite number`);
      } else {
        next.lighting[key] = patch[key];
      }
    }
  }

  return finalizeWorldMutation(worldSpec, next, errors);
}
