/**
 * @fileoverview Blender-style Lighting, True Emissive Lamp & Shadow Controls.
 * All functions are pure: they never mutate the input worldSpec and validate via `validateWorld`.
 */

import { LIMITS, validateWorld } from '../world/validate.js';

/**
 * Supported light preset types.
 * @type {readonly ['sun', 'point', 'spot']}
 */
export const LIGHT_PRESET_TYPES = Object.freeze(['sun', 'point', 'spot']);

export const MAX_LIGHT_INTENSITY = 20;

const VALID_LIGHT_TYPES = new Set(LIGHT_PRESET_TYPES);
const VALID_SHADOW_QUALITIES = new Set(['off', 'low', 'medium', 'high']);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

const LIGHT_DEFAULTS = Object.freeze({
  sun: Object.freeze({
    label: 'Sun Light',
    position: Object.freeze([12, 20, 12]),
    color: '#fff4d6',
    intensity: 2.2,
    direction: Object.freeze([-0.5, -1, -0.5]),
    scale: 0.5,
  }),
  point: Object.freeze({
    label: 'Point Light',
    position: Object.freeze([0, 4, 0]),
    color: '#ffffff',
    intensity: 1.5,
    range: 60,
    scale: 0.25,
  }),
  spot: Object.freeze({
    label: 'Spot Light',
    position: Object.freeze([0, 6, 4]),
    color: '#e6f2ff',
    intensity: 2.0,
    direction: Object.freeze([0, -1, -0.4]),
    range: 60,
    spotAngle: 35,
    scale: 0.3,
  }),
});

const DEFAULT_SHADOW_SETTINGS = Object.freeze({
  enabled: true,
  quality: 'medium',
  intensity: 0.7,
  bias: 0.002,
  softness: 1.0,
  range: 60,
});

function isValidHex(value) {
  return typeof value === 'string' && HEX_COLOR_RE.test(value);
}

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

function isNonZeroVec3(value) {
  return isValidVec3(value) && (value[0] !== 0 || value[1] !== 0 || value[2] !== 0);
}

function countLights(worldSpec) {
  const entities = Array.isArray(worldSpec?.entities) ? worldSpec.entities : [];
  let count = 0;
  for (let i = 0; i < entities.length; i += 1) {
    if (entities[i] && entities[i].light !== undefined && entities[i].light !== null) {
      count += 1;
    }
  }
  return count;
}

function generateUniqueId(prefix, existingSet) {
  let index = 1;
  while (existingSet.has(`${prefix}-${index}`)) {
    index += 1;
  }
  return `${prefix}-${index}`;
}

function finalizeMutation(originalWorld, candidateWorld, preErrors, extra = {}) {
  if (preErrors.length > 0) {
    return { ok: false, worldSpec: originalWorld, errors: preErrors };
  }
  const validation = validateWorld(candidateWorld);
  if (!validation.ok) {
    return { ok: false, worldSpec: originalWorld, errors: validation.errors };
  }
  return { ok: true, worldSpec: candidateWorld, ...extra, errors: [] };
}

/**
 * Adds a Sun, Point, or Spot light entity with an emissive marker material to the world.
 * Enforces Voidwright's maximum of 8 lights (`LIMITS.maxLights`).
 *
 * @param {object} worldSpec
 * @param {'sun' | 'point' | 'spot'} [type='point']
 * @param {{
 *   position?: number[],
 *   color?: string,
 *   intensity?: number,
 *   direction?: number[],
 *   range?: number,
 *   spotAngle?: number,
 * }} [options]
 * @returns {{ ok: boolean, worldSpec: object, entityId?: string, errors: string[] }}
 */
export function addLightEntity(
  worldSpec,
  type = 'point',
  { position, color, intensity, direction, range, spotAngle } = {},
) {
  if (!worldSpec || typeof worldSpec !== 'object') {
    return { ok: false, worldSpec, errors: ['worldSpec must be an object'] };
  }
  if (!VALID_LIGHT_TYPES.has(type)) {
    return {
      ok: false,
      worldSpec,
      errors: [`Light type "${type}" must be one of: ${LIGHT_PRESET_TYPES.join(', ')}`],
    };
  }

  const currentLights = countLights(worldSpec);
  if (currentLights >= LIMITS.maxLights) {
    return {
      ok: false,
      worldSpec,
      errors: [`lights count (${currentLights + 1}) exceeds max (${LIMITS.maxLights})`],
    };
  }

  const preset = LIGHT_DEFAULTS[type];
  const errors = [];

  const resolvedPosition = position !== undefined ? position : preset.position;
  if (!isValidVec3(resolvedPosition)) {
    errors.push('light.position must be a 3-element array of finite numbers');
  }

  const resolvedColor = color !== undefined ? color : preset.color;
  if (!isValidHex(resolvedColor)) {
    errors.push('light.color must be a #rrggbb hex colour');
  }

  const resolvedIntensity = intensity !== undefined ? intensity : preset.intensity;
  if (!isFiniteNum(resolvedIntensity) || resolvedIntensity < 0 || resolvedIntensity > MAX_LIGHT_INTENSITY) {
    errors.push(`light.intensity must be a finite number in [0, ${MAX_LIGHT_INTENSITY}]`);
  }

  const resolvedDirection = direction !== undefined ? direction : preset.direction;
  if (resolvedDirection !== undefined && !isNonZeroVec3(resolvedDirection)) {
    errors.push('light.direction must be a non-zero 3-element array of finite numbers');
  }

  const resolvedRange = range !== undefined ? range : preset.range;
  if (resolvedRange !== undefined && (!isFiniteNum(resolvedRange) || resolvedRange <= 0)) {
    errors.push('light.range must be a positive finite number');
  }

  const resolvedSpotAngle = spotAngle !== undefined ? spotAngle : preset.spotAngle;
  if (
    resolvedSpotAngle !== undefined
    && (!isFiniteNum(resolvedSpotAngle) || resolvedSpotAngle <= 0 || resolvedSpotAngle >= 180)
  ) {
    errors.push('light.spotAngle must be a finite number in (0, 180)');
  }

  if (errors.length > 0) {
    return { ok: false, worldSpec, errors };
  }

  const next = structuredClone(worldSpec);
  if (!Array.isArray(next.materials)) next.materials = [];
  if (!Array.isArray(next.entities)) next.entities = [];

  const entityIds = new Set(next.entities.map((e) => e?.id).filter((v) => typeof v === 'string'));
  const materialIds = new Set(next.materials.map((m) => m?.id).filter((v) => typeof v === 'string'));

  const entityId = generateUniqueId(`light-${type}`, entityIds);
  const matId = generateUniqueId(`mat-${entityId}`, materialIds);

  const emissionStrength = Math.min(10, Math.max(0.5, resolvedIntensity));
  next.materials.push({
    id: matId,
    kind: 'emissive',
    color: resolvedColor,
    roughness: 0.2,
    emissionStrength,
  });

  /** @type {Record<string, unknown>} */
  const light = {
    type,
    color: resolvedColor,
    intensity: resolvedIntensity,
  };
  if (resolvedDirection !== undefined) {
    light.direction = [resolvedDirection[0], resolvedDirection[1], resolvedDirection[2]];
  }
  if (resolvedRange !== undefined) {
    light.range = resolvedRange;
  }
  if (resolvedSpotAngle !== undefined) {
    light.spotAngle = resolvedSpotAngle;
  }

  const suffixNum = entityId.slice(entityId.lastIndexOf('-') + 1);
  next.entities.push({
    id: entityId,
    name: `${preset.label} ${suffixNum}`,
    prim: 'sphere',
    detail: 1,
    material: matId,
    color: resolvedColor,
    position: [resolvedPosition[0], resolvedPosition[1], resolvedPosition[2]],
    scale: preset.scale,
    light,
  });

  return finalizeMutation(worldSpec, next, errors, { entityId });
}

/**
 * Updates light properties on an entity, or removes the light component when `patch === null`.
 * Preserves existing `color`, `intensity`, `range`, `spotAngle`, and `direction` across partial patches,
 * allows any finite `intensity` in `[0, 20]` without snapping back to defaults, and supplies a generous
 * default `range: 60` for point/spot lights when range is not yet set.
 *
 * @param {object} worldSpec
 * @param {string} entityId
 * @param {null | {
 *   type?: 'sun' | 'point' | 'spot',
 *   color?: string,
 *   intensity?: number,
 *   direction?: number[],
 *   range?: number,
 *   spotAngle?: number,
 * }} patch
 * @returns {{ ok: boolean, worldSpec: object, entityId?: string, errors: string[] }}
 */
export function updateEntityLight(worldSpec, entityId, patch) {
  if (!worldSpec || typeof worldSpec !== 'object' || !Array.isArray(worldSpec.entities)) {
    return { ok: false, worldSpec, errors: ['worldSpec.entities must be an array'] };
  }
  const idx = worldSpec.entities.findIndex((e) => e && e.id === entityId);
  if (idx === -1) {
    return { ok: false, worldSpec, errors: [`Entity "${entityId}" not found`] };
  }

  const next = structuredClone(worldSpec);
  const ent = next.entities[idx];

  if (patch === null) {
    delete ent.light;
    return finalizeMutation(worldSpec, next, [], { entityId });
  }

  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    return { ok: false, worldSpec, errors: ['light patch must be an object or null'] };
  }

  const hadLight = ent.light !== undefined && ent.light !== null;
  if (!hadLight && countLights(worldSpec) >= LIMITS.maxLights) {
    return {
      ok: false,
      worldSpec,
      errors: [`lights count (${LIMITS.maxLights + 1}) exceeds max (${LIMITS.maxLights})`],
    };
  }

  const errors = [];
  const nextType = patch.type !== undefined
    ? patch.type
    : (ent.light && typeof ent.light.type === 'string' ? ent.light.type : 'point');

  if (!VALID_LIGHT_TYPES.has(nextType)) {
    errors.push(`light.type "${nextType}" must be one of: ${LIGHT_PRESET_TYPES.join(', ')}`);
  }

  const preset = LIGHT_DEFAULTS[VALID_LIGHT_TYPES.has(nextType) ? nextType : 'point'];
  const currentLight = hadLight && typeof ent.light === 'object'
    ? { ...ent.light }
    : {
      type: nextType,
      color: preset.color,
      intensity: preset.intensity,
    };

  currentLight.type = nextType;
  if (currentLight.color === undefined) {
    currentLight.color = preset.color;
  }
  if (currentLight.intensity === undefined) {
    currentLight.intensity = preset.intensity;
  }
  if ((nextType === 'point' || nextType === 'spot') && currentLight.range === undefined && patch.range === undefined) {
    currentLight.range = preset.range;
  }
  if ((nextType === 'sun' || nextType === 'spot') && currentLight.direction === undefined && patch.direction === undefined) {
    currentLight.direction = [preset.direction[0], preset.direction[1], preset.direction[2]];
  }
  if (nextType === 'spot' && currentLight.spotAngle === undefined && patch.spotAngle === undefined) {
    currentLight.spotAngle = preset.spotAngle;
  }

  if (patch.color !== undefined) {
    if (!isValidHex(patch.color)) errors.push('light.color must be a #rrggbb hex colour');
    else currentLight.color = patch.color;
  }

  if (patch.intensity !== undefined) {
    if (!isFiniteNum(patch.intensity) || patch.intensity < 0 || patch.intensity > MAX_LIGHT_INTENSITY) {
      errors.push(`light.intensity must be a finite number in [0, ${MAX_LIGHT_INTENSITY}]`);
    } else {
      currentLight.intensity = patch.intensity;
    }
  }

  if (patch.direction !== undefined) {
    if (!isNonZeroVec3(patch.direction)) {
      errors.push('light.direction must be a non-zero 3-element array of finite numbers');
    } else {
      currentLight.direction = [patch.direction[0], patch.direction[1], patch.direction[2]];
    }
  }

  if (patch.range !== undefined) {
    if (!isFiniteNum(patch.range) || patch.range <= 0) {
      errors.push('light.range must be a positive finite number');
    } else {
      currentLight.range = patch.range;
    }
  }

  if (patch.spotAngle !== undefined) {
    if (!isFiniteNum(patch.spotAngle) || patch.spotAngle <= 0 || patch.spotAngle >= 180) {
      errors.push('light.spotAngle must be a finite number in (0, 180)');
    } else {
      currentLight.spotAngle = patch.spotAngle;
    }
  }

  ent.light = currentLight;
  return finalizeMutation(worldSpec, next, errors, { entityId });
}

/**
 * Updates validated `worldSpec.shadows` configuration.
 *
 * @param {object} worldSpec
 * @param {{
 *   enabled?: boolean,
 *   quality?: 'off' | 'low' | 'medium' | 'high',
 *   intensity?: number,
 *   bias?: number,
 *   softness?: number,
 *   range?: number,
 * }} [patch]
 * @returns {{ ok: boolean, worldSpec: object, errors: string[] }}
 */
export function updateShadowSettings(
  worldSpec,
  { enabled, quality, intensity, bias, softness, range } = {},
) {
  if (!worldSpec || typeof worldSpec !== 'object') {
    return { ok: false, worldSpec, errors: ['worldSpec must be an object'] };
  }

  const errors = [];
  const next = structuredClone(worldSpec);
  const existing = next.shadows && typeof next.shadows === 'object' && !Array.isArray(next.shadows)
    ? next.shadows
    : {};
  const shadows = { ...DEFAULT_SHADOW_SETTINGS, ...existing };

  if (enabled !== undefined) {
    if (typeof enabled !== 'boolean') errors.push('shadows.enabled must be a boolean');
    else shadows.enabled = enabled;
  }

  if (quality !== undefined) {
    if (!VALID_SHADOW_QUALITIES.has(quality)) {
      errors.push('shadows.quality must be one of: off, low, medium, high');
    } else {
      shadows.quality = quality;
      if (enabled === undefined && quality === 'off') {
        shadows.enabled = false;
      }
    }
  }

  if (intensity !== undefined) {
    if (!isFiniteNum(intensity) || intensity < 0 || intensity > 1) {
      errors.push('shadows.intensity must be a finite number in [0, 1]');
    } else {
      shadows.intensity = intensity;
    }
  }

  if (bias !== undefined) {
    if (!isFiniteNum(bias) || bias < 0 || bias > 0.1) {
      errors.push('shadows.bias must be a finite number in [0, 0.1]');
    } else {
      shadows.bias = bias;
    }
  }

  if (softness !== undefined) {
    if (!isFiniteNum(softness) || softness < 0 || softness > 8) {
      errors.push('shadows.softness must be a finite number in [0, 8]');
    } else {
      shadows.softness = softness;
    }
  }

  if (range !== undefined) {
    if (!isFiniteNum(range) || range <= 0) {
      errors.push('shadows.range must be a positive finite number');
    } else {
      shadows.range = range;
    }
  }

  next.shadows = shadows;
  return finalizeMutation(worldSpec, next, errors);
}

/**
 * Updates `material.emissionStrength` (`0..10`) and sets `kind: 'emissive'` when `> 0`.
 *
 * @param {object} worldSpec
 * @param {string} matId
 * @param {number} emissionStrength
 * @returns {{ ok: boolean, worldSpec: object, errors: string[] }}
 */
export function updateMaterialEmission(worldSpec, matId, emissionStrength) {
  if (!worldSpec || typeof worldSpec !== 'object' || !Array.isArray(worldSpec.materials)) {
    return { ok: false, worldSpec, errors: ['worldSpec.materials must be an array'] };
  }
  const idx = worldSpec.materials.findIndex((m) => m && m.id === matId);
  if (idx === -1) {
    return { ok: false, worldSpec, errors: [`Material "${matId}" not found`] };
  }
  if (!isFiniteNum(emissionStrength) || emissionStrength < 0 || emissionStrength > 10) {
    return {
      ok: false,
      worldSpec,
      errors: ['material.emissionStrength must be a finite number in [0, 10]'],
    };
  }

  const next = structuredClone(worldSpec);
  const mat = next.materials[idx];
  mat.emissionStrength = emissionStrength;
  if (emissionStrength > 0) {
    mat.kind = 'emissive';
  }

  return finalizeMutation(worldSpec, next, []);
}
