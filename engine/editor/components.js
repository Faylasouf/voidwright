/**
 * Enterprise Object Components & Pattern Spawners for the Voidwright editor.
 * All operations are pure functions that return a deep-cloned `worldSpec`
 * validated against the Voidwright v1.0 schema (`assertValidWorld`).
 *
 * Plain ES module, zero dependencies, pure Node-runnable.
 */

import { LIMITS, assertValidWorld } from '../world/validate.js';

const VALID_COLLIDER_SHAPES = new Set(['sphere', 'box', 'capsule']);
const VALID_PATTERN_MODES = new Set(['grid', 'line', 'circle']);

function cloneValue(value) {
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function isValidVec3(value) {
  return Array.isArray(value) && value.length === 3 && value.every(isFiniteNumber);
}

function findEntityOrThrow(worldSpec, entityId) {
  if (!worldSpec || typeof worldSpec !== 'object' || !Array.isArray(worldSpec.entities)) {
    throw new TypeError('worldSpec must be an object with an entities array');
  }
  const ent = worldSpec.entities.find((e) => e && e.id === entityId);
  if (!ent) {
    throw new Error(`Entity "${String(entityId)}" not found in worldSpec`);
  }
  return ent;
}

function makeUniquePatternId(baseId, mode, index, existingIds) {
  const cleanBase = typeof baseId === 'string' && baseId.length > 0 ? baseId : 'entity';
  let attempt = index;
  while (true) {
    const suffix = `_${mode}_${attempt}`;
    const maxBaseLen = Math.max(1, LIMITS.maxStringLength - suffix.length);
    const candidate = `${cleanBase.slice(0, maxBaseLen)}${suffix}`;
    if (!existingIds.has(candidate)) {
      existingIds.add(candidate);
      return candidate;
    }
    attempt += 1;
  }
}

function computeEntityBottomOffset(entity, meshes) {
  let scaleY = 1;
  if (typeof entity.scale === 'number' && Number.isFinite(entity.scale)) {
    scaleY = Math.abs(entity.scale);
  } else if (Array.isArray(entity.scale) && entity.scale.length === 3 && Number.isFinite(entity.scale[1])) {
    scaleY = Math.abs(entity.scale[1]);
  }

  if (entity.prim === 'sphere') {
    // Unit cube-sphere has radius 1.0 (-1..1)
    return 1.0 * scaleY;
  }
  if (entity.prim === 'box') {
    // Unit box spans -0.5..0.5
    return 0.5 * scaleY;
  }
  if (entity.prim === 'torus') {
    // Unit torus in XZ plane has default tubeRadius 0.18
    return 0.18 * scaleY;
  }
  if (entity.prim === 'mesh' && typeof entity.mesh === 'string' && Array.isArray(meshes)) {
    const mesh = meshes.find((m) => m && m.id === entity.mesh);
    if (mesh && Array.isArray(mesh.positions) && mesh.positions.length >= 3) {
      let minY = Infinity;
      for (let i = 1; i < mesh.positions.length; i += 3) {
        const y = mesh.positions[i];
        if (Number.isFinite(y) && y < minY) minY = y;
      }
      if (Number.isFinite(minY)) {
        return -minY * scaleY;
      }
    }
  }
  return 0.5 * scaleY;
}

/**
 * Attaches or removes a physics collider component (`entity.collider`) on an entity.
 * Pass `null` to remove the collider component.
 *
 * @param {object} worldSpec
 * @param {string} entityId
 * @param {{ shape?: 'sphere' | 'box' | 'capsule', radius?: number, halfExtents?: [number, number, number], isTrigger?: boolean, mass?: number, restitution?: number } | null} config
 * @returns {object} Cloned and validated `worldSpec`.
 */
export function setColliderComponent(worldSpec, entityId, config) {
  const nextWorld = cloneValue(worldSpec);
  const entity = findEntityOrThrow(nextWorld, entityId);

  if (config === null) {
    delete entity.collider;
    assertValidWorld(nextWorld);
    return nextWorld;
  }

  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    throw new TypeError('collider config must be an object or null');
  }

  const {
    shape = 'sphere',
    radius = 1,
    halfExtents = [1, 1, 1],
    isTrigger = false,
    mass = 1,
    restitution = 0.4,
  } = config;

  if (!VALID_COLLIDER_SHAPES.has(shape)) {
    throw new RangeError(`Invalid collider shape "${String(shape)}" (expected sphere, box, or capsule)`);
  }
  if (!isFiniteNumber(radius) || radius <= 0) {
    throw new RangeError('collider radius must be a positive finite number');
  }
  if (!isValidVec3(halfExtents) || halfExtents.some((v) => v <= 0)) {
    throw new RangeError('collider halfExtents must be a 3-element array of positive finite numbers');
  }
  if (!isFiniteNumber(mass) || mass < 0) {
    throw new RangeError('collider mass must be a non-negative finite number');
  }
  if (!isFiniteNumber(restitution) || restitution < 0 || restitution > 1) {
    throw new RangeError('collider restitution must be a finite number in [0, 1]');
  }

  entity.collider = {
    shape,
    radius,
    halfExtents: [halfExtents[0], halfExtents[1], halfExtents[2]],
    isTrigger: Boolean(isTrigger),
    mass,
    restitution,
  };

  assertValidWorld(nextWorld);
  return nextWorld;
}

/**
 * Attaches or removes a spatial audio emitter component (`entity.audio`) on an entity.
 * Pass `null` to remove the audio emitter component.
 *
 * @param {object} worldSpec
 * @param {string} entityId
 * @param {{ clip?: string, volume?: number, maxDistance?: number, loop?: boolean, autoplay?: boolean } | null} config
 * @returns {object} Cloned and validated `worldSpec`.
 */
export function setAudioEmitterComponent(worldSpec, entityId, config) {
  const nextWorld = cloneValue(worldSpec);
  const entity = findEntityOrThrow(nextWorld, entityId);

  if (config === null) {
    delete entity.audio;
    assertValidWorld(nextWorld);
    return nextWorld;
  }

  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    throw new TypeError('audio emitter config must be an object or null');
  }

  const {
    clip = 'chime',
    volume = 0.8,
    maxDistance = 30,
    loop = false,
    autoplay = false,
  } = config;

  if (typeof clip !== 'string' || clip.trim().length === 0 || clip.trim().length > LIMITS.maxStringLength) {
    throw new TypeError(`audio clip must be a non-empty string (<= ${LIMITS.maxStringLength} chars)`);
  }
  if (!isFiniteNumber(volume) || volume < 0 || volume > 1) {
    throw new RangeError('audio volume must be a finite number in [0, 1]');
  }
  if (!isFiniteNumber(maxDistance) || maxDistance <= 0) {
    throw new RangeError('audio maxDistance must be a positive finite number');
  }

  entity.audio = {
    clip: clip.trim(),
    volume,
    maxDistance,
    loop: Boolean(loop),
    autoplay: Boolean(autoplay),
  };

  assertValidWorld(nextWorld);
  return nextWorld;
}

/**
 * Sets organizational tags, rendering/collision layer, visibility, and lock state on an entity.
 *
 * @param {object} worldSpec
 * @param {string} entityId
 * @param {{ tags?: string[], layer?: string, hidden?: boolean, locked?: boolean }} [options]
 * @returns {object} Cloned and validated `worldSpec`.
 */
export function setEntityTagsAndLayer(
  worldSpec,
  entityId,
  { tags = [], layer = 'Default', hidden = false, locked = false } = {},
) {
  const nextWorld = cloneValue(worldSpec);
  const entity = findEntityOrThrow(nextWorld, entityId);

  if (!Array.isArray(tags)) {
    throw new TypeError('tags must be an array of strings');
  }
  const normalizedTags = [];
  const seen = new Set();
  for (let i = 0; i < tags.length; i += 1) {
    const raw = tags[i];
    if (typeof raw !== 'string') {
      throw new TypeError(`tags[${i}] must be a string`);
    }
    const trimmed = raw.trim();
    if (trimmed.length > LIMITS.maxStringLength) {
      throw new RangeError(`tags[${i}] exceeds max string length (${LIMITS.maxStringLength})`);
    }
    if (trimmed.length > 0 && !seen.has(trimmed)) {
      seen.add(trimmed);
      normalizedTags.push(trimmed);
    }
  }

  if (typeof layer !== 'string' || layer.trim().length === 0 || layer.trim().length > LIMITS.maxStringLength) {
    throw new TypeError(`layer must be a non-empty string (<= ${LIMITS.maxStringLength} chars)`);
  }

  entity.tags = normalizedTags;
  entity.layer = layer.trim();
  entity.hidden = Boolean(hidden);
  entity.locked = Boolean(locked);

  assertValidWorld(nextWorld);
  return nextWorld;
}

/**
 * Places the bottom of each targeted entity cleanly onto `floorY` using its
 * primitive geometry bounds and Y scale.
 *
 * @param {object} worldSpec
 * @param {string[]} entityIds
 * @param {number} [floorY=0]
 * @returns {object} Cloned and validated `worldSpec`.
 */
export function snapEntitiesToFloor(worldSpec, entityIds, floorY = 0) {
  if (!worldSpec || typeof worldSpec !== 'object' || !Array.isArray(worldSpec.entities)) {
    throw new TypeError('worldSpec must be an object with an entities array');
  }
  if (!isFiniteNumber(floorY)) {
    throw new RangeError('floorY must be a finite number');
  }

  const nextWorld = cloneValue(worldSpec);
  const targetSet = new Set(Array.isArray(entityIds) ? entityIds : []);
  const meshes = Array.isArray(nextWorld.meshes) ? nextWorld.meshes : [];

  for (let i = 0; i < nextWorld.entities.length; i += 1) {
    const ent = nextWorld.entities[i];
    if (!ent || !targetSet.has(ent.id)) continue;
    if (!isValidVec3(ent.position)) continue;
    const bottomOffset = computeEntityBottomOffset(ent, meshes);
    ent.position = [ent.position[0], floorY + bottomOffset, ent.position[2]];
  }

  assertValidWorld(nextWorld);
  return nextWorld;
}

/**
 * Unity/Blender Array Modifier-style pattern spawner (`grid`, `line`, or `circle`)
 * that clones `templateEntityId` into deterministic unique-ID entities and
 * validates the resulting world against Voidwright v1.0.
 *
 * - `'grid'`: spawns a `countX` by `countZ` XZ grid starting from the template's position
 *   (skipping `(0, 0)` where the template already sits, producing `countX * countZ - 1` new entities).
 * - `'line'`: spawns `countX - 1` copies along `+X` spaced by `spacing` from the template.
 * - `'circle'`: spawns `countX` copies evenly spaced on a ring of `radius` around the template's XZ center.
 *
 * @param {object} worldSpec
 * @param {string} templateEntityId
 * @param {{ mode?: 'grid' | 'line' | 'circle', countX?: number, countZ?: number, spacing?: number, radius?: number }} [options]
 * @returns {object} Cloned and validated `worldSpec`.
 */
export function spawnObjectPattern(
  worldSpec,
  templateEntityId,
  { mode = 'grid', countX = 3, countZ = 3, spacing = 3, radius = 6 } = {},
) {
  const nextWorld = cloneValue(worldSpec);
  const template = findEntityOrThrow(nextWorld, templateEntityId);

  if (!VALID_PATTERN_MODES.has(mode)) {
    throw new RangeError(`Invalid pattern mode "${String(mode)}" (expected grid, line, or circle)`);
  }
  if (!Number.isInteger(countX) || countX < 1) {
    throw new RangeError('countX must be a positive integer');
  }
  if (mode === 'grid' && (!Number.isInteger(countZ) || countZ < 1)) {
    throw new RangeError('countZ must be a positive integer');
  }
  if ((mode === 'grid' || mode === 'line') && !isFiniteNumber(spacing)) {
    throw new RangeError('spacing must be a finite number');
  }
  if (mode === 'circle' && (!isFiniteNumber(radius) || radius <= 0)) {
    throw new RangeError('radius must be a positive finite number');
  }

  const [ox, oy, oz] = template.position;
  /** @type {Array<[number, number, number]>} */
  const positions = [];

  if (mode === 'grid') {
    for (let iz = 0; iz < countZ; iz += 1) {
      for (let ix = 0; ix < countX; ix += 1) {
        if (ix === 0 && iz === 0) continue;
        positions.push([ox + ix * spacing, oy, oz + iz * spacing]);
      }
    }
  } else if (mode === 'line') {
    for (let ix = 1; ix < countX; ix += 1) {
      positions.push([ox + ix * spacing, oy, oz]);
    }
  } else if (mode === 'circle') {
    for (let i = 0; i < countX; i += 1) {
      const angle = (2 * Math.PI * i) / countX;
      positions.push([
        ox + Math.cos(angle) * radius,
        oy,
        oz + Math.sin(angle) * radius,
      ]);
    }
  }

  const existingIds = new Set(nextWorld.entities.map((e) => e.id));
  for (let i = 0; i < positions.length; i += 1) {
    const clone = cloneValue(template);
    const newId = makeUniquePatternId(template.id, mode, i + 1, existingIds);
    clone.id = newId;
    clone.position = positions[i];
    if (typeof clone.name === 'string' && clone.name.length > 0) {
      const suffix = ` #${i + 1}`;
      const maxLen = Math.max(1, LIMITS.maxStringLength - suffix.length);
      clone.name = `${clone.name.slice(0, maxLen)}${suffix}`;
    }
    nextWorld.entities.push(clone);
  }

  assertValidWorld(nextWorld);
  return nextWorld;
}
