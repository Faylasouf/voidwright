/**
 * @fileoverview Blender-style multi-light & true emissive lamp rig (up to 8 lights).
 * Allocates fixed typed arrays once for zero per-frame allocations in hot paths.
 */

export const MAX_LIGHTS = 8;

export const LIGHT_TYPE_POINT = 0;
export const LIGHT_TYPE_SUN = 1;
export const LIGHT_TYPE_SPOT = 2;

const DEFAULT_POINT_RANGE = 40;
const DEFAULT_EMISSIVE_STRENGTH = 1.8;
const DEFAULT_EMISSIVE_RANGE = 24;
const DEFAULT_SPOT_ANGLE_RAD = Math.PI / 4;

// Zero-allocation scratch buffers & WeakMap material lookup cache per worldSpec
const scratchRgb = new Float32Array(3);
const materialCache = new WeakMap();

/**
 * Converts a single sRGB channel [0..1] to linear space.
 * @param {number} c
 * @returns {number}
 */
function srgbToLinear(c) {
  const clamped = c < 0 ? 0 : c > 1 ? 1 : c;
  return clamped <= 0.04045
    ? clamped / 12.92
    : Math.pow((clamped + 0.055) / 1.055, 2.4);
}

/**
 * Parses a hex color string ("#rrggbb" or "#rgb") or 3-element array into linear RGB in `out`.
 * @param {string | ArrayLike<number> | undefined} color
 * @param {Float32Array} out
 */
function parseLinearRgb(color, out) {
  let r = 1;
  let g = 1;
  let b = 1;

  if (typeof color === 'string' && color.length > 0) {
    const raw = color.charCodeAt(0) === 35 ? color.slice(1) : color;
    if (raw.length === 6) {
      const value = Number.parseInt(raw, 16);
      if (Number.isFinite(value)) {
        r = ((value >> 16) & 255) / 255;
        g = ((value >> 8) & 255) / 255;
        b = (value & 255) / 255;
      }
    } else if (raw.length === 3) {
      const value = Number.parseInt(raw, 16);
      if (Number.isFinite(value)) {
        r = (((value >> 8) & 15) * 17) / 255;
        g = (((value >> 4) & 15) * 17) / 255;
        b = ((value & 15) * 17) / 255;
      }
    }
  } else if (color && typeof color === 'object' && color.length >= 3) {
    r = Number.isFinite(color[0]) ? color[0] : 1;
    g = Number.isFinite(color[1]) ? color[1] : 1;
    b = Number.isFinite(color[2]) ? color[2] : 1;
  }

  out[0] = srgbToLinear(r);
  out[1] = srgbToLinear(g);
  out[2] = srgbToLinear(b);
}

/**
 * Returns a cached Map<id, material> for a worldSpec to avoid per-frame allocations.
 * @param {object} worldSpec
 * @returns {Map<string, object> | null}
 */
function getMaterialMap(worldSpec) {
  if (!worldSpec || !Array.isArray(worldSpec.materials)) return null;
  let map = materialCache.get(worldSpec);
  if (!map || map.size !== worldSpec.materials.length) {
    map = new Map();
    for (let i = 0; i < worldSpec.materials.length; i += 1) {
      const mat = worldSpec.materials[i];
      if (mat && typeof mat.id === 'string') {
        map.set(mat.id, mat);
      }
    }
    materialCache.set(worldSpec, map);
  }
  return map;
}

/**
 * Resolves a finite angle in radians (auto-converts degree values > PI).
 * @param {number | undefined} angle
 * @param {number} fallbackRad
 * @returns {number}
 */
function resolveAngleRad(angle, fallbackRad) {
  if (typeof angle !== 'number' || !Number.isFinite(angle) || angle <= 0) {
    return fallbackRad;
  }
  const rad = angle > Math.PI ? (angle * Math.PI) / 180 : angle;
  return rad < 0.01 ? 0.01 : rad > Math.PI * 0.5 ? Math.PI * 0.5 : rad;
}

/**
 * Resolves light type string/number to numeric light type constant.
 * @param {string | number | undefined} type
 * @returns {number}
 */
function resolveLightType(type) {
  if (type === 'sun' || type === LIGHT_TYPE_SUN) return LIGHT_TYPE_SUN;
  if (type === 'spot' || type === LIGHT_TYPE_SPOT) return LIGHT_TYPE_SPOT;
  return LIGHT_TYPE_POINT;
}

/**
 * Allocates a fixed-capacity multi-light rig with zero per-frame allocations.
 * @returns {{
 *   maxLights: number,
 *   positions: Float32Array,
 *   directions: Float32Array,
 *   colors: Float32Array,
 *   params: Float32Array,
 *   count: number,
 *   hasSun: boolean,
 *   sunDirection: number[],
 *   _summary: { count: number, hasSun: boolean, sunDirection: number[] },
 * }}
 */
export function createLightRig() {
  const sunDirection = [0, -1, 0];
  const summary = {
    count: 0,
    hasSun: false,
    sunDirection,
  };
  return {
    maxLights: MAX_LIGHTS,
    positions: new Float32Array(MAX_LIGHTS * 3),
    directions: new Float32Array(MAX_LIGHTS * 3),
    colors: new Float32Array(MAX_LIGHTS * 3),
    params: new Float32Array(MAX_LIGHTS * 4),
    count: 0,
    hasSun: false,
    sunDirection,
    _summary: summary,
  };
}

/**
 * Packs explicit scene lights (Sun, Point, Spot) and automatic emissive-material lamps
 * into the rig's fixed typed arrays (up to MAX_LIGHTS = 8). Zero per-frame allocations.
 *
 * @param {ReturnType<typeof createLightRig>} rig
 * @param {object | null | undefined} worldSpec
 * @param {object | null | undefined} scene
 * @param {ArrayLike<number> | null | undefined} cameraPosition
 * @returns {{ count: number, hasSun: boolean, sunDirection: number[] }}
 */
export function packSceneLights(rig, worldSpec, scene, cameraPosition) {
  const positions = rig.positions;
  const directions = rig.directions;
  const colors = rig.colors;
  const params = rig.params;

  const camX = cameraPosition && Number.isFinite(cameraPosition[0]) ? cameraPosition[0] : 0;
  const camY = cameraPosition && Number.isFinite(cameraPosition[1]) ? cameraPosition[1] : 0;
  const camZ = cameraPosition && Number.isFinite(cameraPosition[2]) ? cameraPosition[2] : 0;

  const entities = worldSpec && Array.isArray(worldSpec.entities) ? worldSpec.entities : null;
  const matMap = getMaterialMap(worldSpec);
  const entityIndexById = scene && scene.entityIndexById ? scene.entityIndexById : null;
  const worldPosArr = scene && scene.worldPosition ? scene.worldPosition : null;

  let count = 0;
  let hasSun = false;
  let sunDx = 0;
  let sunDy = -1;
  let sunDz = 0;

  if (entities) {
    // Pass 1: Explicit entity lights (sun, point, spot)
    for (let i = 0; i < entities.length && count < MAX_LIGHTS; i += 1) {
      const ent = entities[i];
      if (!ent || !ent.light || typeof ent.light !== 'object') continue;

      const light = ent.light;
      const type = resolveLightType(light.type);
      const intensity = typeof light.intensity === 'number' && Number.isFinite(light.intensity)
        ? Math.max(0, light.intensity)
        : 1.0;

      const mat = matMap && typeof ent.material === 'string' ? matMap.get(ent.material) : null;
      parseLinearRgb(light.color || ent.color || (mat && mat.color) || '#ffffff', scratchRgb);

      // Resolve world position (prefer live scene.worldPosition, fallback to entity.position)
      let wx = 0;
      let wy = 0;
      let wz = 0;
      const sceneIdx = entityIndexById && typeof ent.id === 'string' ? entityIndexById.get(ent.id) : undefined;
      if (sceneIdx !== undefined && worldPosArr) {
        const pOff = sceneIdx * 3;
        wx = Number.isFinite(worldPosArr[pOff]) ? worldPosArr[pOff] : 0;
        wy = Number.isFinite(worldPosArr[pOff + 1]) ? worldPosArr[pOff + 1] : 0;
        wz = Number.isFinite(worldPosArr[pOff + 2]) ? worldPosArr[pOff + 2] : 0;
      } else if (Array.isArray(ent.position) && ent.position.length >= 3) {
        wx = Number.isFinite(ent.position[0]) ? ent.position[0] : 0;
        wy = Number.isFinite(ent.position[1]) ? ent.position[1] : 0;
        wz = Number.isFinite(ent.position[2]) ? ent.position[2] : 0;
      }

      // Resolve normalized direction for sun / spot
      let dx = 0;
      let dy = -1;
      let dz = 0;
      if (type === LIGHT_TYPE_SUN || type === LIGHT_TYPE_SPOT) {
        const rawDir = light.direction;
        if (rawDir && rawDir.length >= 3) {
          const rx = Number.isFinite(rawDir[0]) ? rawDir[0] : 0;
          const ry = Number.isFinite(rawDir[1]) ? rawDir[1] : -1;
          const rz = Number.isFinite(rawDir[2]) ? rawDir[2] : 0;
          const len = Math.hypot(rx, ry, rz);
          if (len > 1e-6) {
            dx = rx / len;
            dy = ry / len;
            dz = rz / len;
          }
        }
      } else {
        dx = 0;
        dy = 0;
        dz = 0;
      }

      const vOff = count * 3;
      const pOff = count * 4;

      if (type === LIGHT_TYPE_SUN) {
        positions[vOff] = dx;
        positions[vOff + 1] = dy;
        positions[vOff + 2] = dz;
        directions[vOff] = dx;
        directions[vOff + 1] = dy;
        directions[vOff + 2] = dz;
        if (!hasSun) {
          hasSun = true;
          sunDx = dx;
          sunDy = dy;
          sunDz = dz;
        }
      } else {
        positions[vOff] = wx - camX;
        positions[vOff + 1] = wy - camY;
        positions[vOff + 2] = wz - camZ;
        directions[vOff] = dx;
        directions[vOff + 1] = dy;
        directions[vOff + 2] = dz;
      }

      colors[vOff] = scratchRgb[0] * intensity;
      colors[vOff + 1] = scratchRgb[1] * intensity;
      colors[vOff + 2] = scratchRgb[2] * intensity;

      const range = type === LIGHT_TYPE_SUN
        ? 0
        : (typeof light.range === 'number' && Number.isFinite(light.range) && light.range > 0
          ? light.range
          : DEFAULT_POINT_RANGE);

      let spotCosOuter = 0;
      let spotCosInner = 0;
      if (type === LIGHT_TYPE_SPOT) {
        const outerRad = resolveAngleRad(light.spotAngle, DEFAULT_SPOT_ANGLE_RAD);
        const innerRad = light.spotInnerAngle !== undefined
          ? Math.min(outerRad, resolveAngleRad(light.spotInnerAngle, outerRad * 0.75))
          : outerRad * 0.75;
        spotCosOuter = Math.cos(outerRad);
        spotCosInner = Math.max(spotCosOuter, Math.cos(innerRad));
      }

      params[pOff] = type;
      params[pOff + 1] = range;
      params[pOff + 2] = spotCosOuter;
      params[pOff + 3] = spotCosInner;

      count += 1;
    }

    // Pass 2: True Emissive Lamps — emissive-material entities without explicit entity.light
    if (matMap && count < MAX_LIGHTS) {
      for (let i = 0; i < entities.length && count < MAX_LIGHTS; i += 1) {
        const ent = entities[i];
        if (!ent || ent.light) continue;
        const mat = typeof ent.material === 'string' ? matMap.get(ent.material) : null;
        if (!mat || mat.kind !== 'emissive') continue;

        let wx = 0;
        let wy = 0;
        let wz = 0;
        const sceneIdx = entityIndexById && typeof ent.id === 'string' ? entityIndexById.get(ent.id) : undefined;
        if (sceneIdx !== undefined && worldPosArr) {
          const pOff = sceneIdx * 3;
          wx = Number.isFinite(worldPosArr[pOff]) ? worldPosArr[pOff] : 0;
          wy = Number.isFinite(worldPosArr[pOff + 1]) ? worldPosArr[pOff + 1] : 0;
          wz = Number.isFinite(worldPosArr[pOff + 2]) ? worldPosArr[pOff + 2] : 0;
        } else if (Array.isArray(ent.position) && ent.position.length >= 3) {
          wx = Number.isFinite(ent.position[0]) ? ent.position[0] : 0;
          wy = Number.isFinite(ent.position[1]) ? ent.position[1] : 0;
          wz = Number.isFinite(ent.position[2]) ? ent.position[2] : 0;
        }

        const rawStrength = ent.emissionStrength !== undefined
          ? ent.emissionStrength
          : mat.emissionStrength;
        const emissionStrength = typeof rawStrength === 'number' && Number.isFinite(rawStrength)
          ? Math.max(0, rawStrength)
          : DEFAULT_EMISSIVE_STRENGTH;

        const rawRange = ent.emissionRange !== undefined
          ? ent.emissionRange
          : mat.emissionRange;
        const range = typeof rawRange === 'number' && Number.isFinite(rawRange) && rawRange > 0
          ? rawRange
          : DEFAULT_EMISSIVE_RANGE;

        parseLinearRgb(ent.color || mat.color || '#ffffff', scratchRgb);

        const vOff = count * 3;
        const pOff = count * 4;

        positions[vOff] = wx - camX;
        positions[vOff + 1] = wy - camY;
        positions[vOff + 2] = wz - camZ;

        directions[vOff] = 0;
        directions[vOff + 1] = 0;
        directions[vOff + 2] = 0;

        colors[vOff] = scratchRgb[0] * emissionStrength;
        colors[vOff + 1] = scratchRgb[1] * emissionStrength;
        colors[vOff + 2] = scratchRgb[2] * emissionStrength;

        params[pOff] = LIGHT_TYPE_POINT;
        params[pOff + 1] = range;
        params[pOff + 2] = 0;
        params[pOff + 3] = 0;

        count += 1;
      }
    }
  }

  // Zero out unused light slots so stale frame data never leaks
  for (let i = count; i < MAX_LIGHTS; i += 1) {
    const vOff = i * 3;
    const pOff = i * 4;
    positions[vOff] = 0;
    positions[vOff + 1] = 0;
    positions[vOff + 2] = 0;
    directions[vOff] = 0;
    directions[vOff + 1] = 0;
    directions[vOff + 2] = 0;
    colors[vOff] = 0;
    colors[vOff + 1] = 0;
    colors[vOff + 2] = 0;
    params[pOff] = 0;
    params[pOff + 1] = 0;
    params[pOff + 2] = 0;
    params[pOff + 3] = 0;
  }

  rig.count = count;
  rig.hasSun = hasSun;
  rig.sunDirection[0] = sunDx;
  rig.sunDirection[1] = sunDy;
  rig.sunDirection[2] = sunDz;

  const summary = rig._summary;
  summary.count = count;
  summary.hasSun = hasSun;
  return summary;
}
