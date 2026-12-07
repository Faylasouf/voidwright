/**
 * One-click professional Environment Presets & Entity Rigs for the Voidwright editor.
 * Strictly conforms to Voidwright v1.0 world schema (validated by engine/world/validate.js).
 * Fully deterministic: all IDs, seeds, and coordinates are static and reproducible.
 */

function deepClone(value) {
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

function allocateUniqueId(base, usedSet) {
  if (!usedSet.has(base)) {
    usedSet.add(base);
    return base;
  }
  let suffix = 2;
  while (usedSet.has(`${base}_${suffix}`)) {
    suffix += 1;
  }
  const unique = `${base}_${suffix}`;
  usedSet.add(unique);
  return unique;
}

/**
 * Built-in Voidwright v1.0 environment presets (sky + stars).
 */
export const ENVIRONMENT_PRESETS = Object.freeze({
  'studio-dark': Object.freeze({
    key: 'studio-dark',
    label: 'Studio Dark',
    sky: Object.freeze({
      seed: 101,
      baseColor: '#0c0f16',
      nebula: Object.freeze({
        colors: Object.freeze(['#1c2436', '#283148']),
        density: 0.25,
        scale: 3.0,
      }),
    }),
    stars: Object.freeze({
      seed: 102,
      count: 600,
      minRadius: 500,
      maxRadius: 1200,
      size: 1.4,
      palette: Object.freeze(['#dce6ff', '#ffffff', '#b8c7e0']),
    }),
  }),
  'deep-nebula': Object.freeze({
    key: 'deep-nebula',
    label: 'Deep Nebula',
    sky: Object.freeze({
      seed: 1337,
      baseColor: '#05020f',
      nebula: Object.freeze({
        colors: Object.freeze(['#4b1c85', '#8c1f6a', '#1d4d8f']),
        density: 0.78,
        scale: 2.4,
      }),
    }),
    stars: Object.freeze({
      seed: 42,
      count: 5000,
      minRadius: 500,
      maxRadius: 1400,
      size: 2.1,
      palette: Object.freeze(['#cfd8ff', '#ffffff', '#e6c8ff', '#ffd9b3']),
    }),
  }),
  'golden-horizon': Object.freeze({
    key: 'golden-horizon',
    label: 'Golden Horizon',
    sky: Object.freeze({
      seed: 707,
      baseColor: '#160c07',
      nebula: Object.freeze({
        colors: Object.freeze(['#a64b17', '#e09132', '#4a233d']),
        density: 0.65,
        scale: 2.1,
      }),
    }),
    stars: Object.freeze({
      seed: 708,
      count: 3200,
      minRadius: 480,
      maxRadius: 1350,
      size: 1.9,
      palette: Object.freeze(['#fff2d6', '#ffd28a', '#ffffff', '#ffb07c']),
    }),
  }),
  'abyssal-void': Object.freeze({
    key: 'abyssal-void',
    label: 'Abyssal Void',
    sky: Object.freeze({
      seed: 909,
      baseColor: '#02050a',
      nebula: Object.freeze({
        colors: Object.freeze(['#082436', '#0e3b43']),
        density: 0.42,
        scale: 2.8,
      }),
    }),
    stars: Object.freeze({
      seed: 910,
      count: 1800,
      minRadius: 600,
      maxRadius: 1600,
      size: 1.6,
      palette: Object.freeze(['#88d4ff', '#c2f0ff', '#ffffff']),
    }),
  }),
});

/**
 * Applies an environment preset to a Voidwright v1.0 worldSpec without mutating the input.
 * @param {object} worldSpec
 * @param {keyof typeof ENVIRONMENT_PRESETS} presetKey
 * @returns {object} Cloned worldSpec with preset sky and stars applied
 */
export function applyEnvironmentPreset(worldSpec, presetKey) {
  if (!worldSpec || typeof worldSpec !== 'object' || Array.isArray(worldSpec)) {
    throw new TypeError('worldSpec must be a non-null object');
  }
  const preset = ENVIRONMENT_PRESETS[presetKey];
  if (!preset) {
    throw new Error(`Unknown environment preset: "${String(presetKey)}"`);
  }

  const next = deepClone(worldSpec);
  next.sky = deepClone(preset.sky);
  next.stars = deepClone(preset.stars);
  return next;
}

/**
 * Built-in Voidwright v1.0 entity rig presets.
 */
export const RIG_PRESETS = Object.freeze({
  'three-point-lights': Object.freeze({
    key: 'three-point-lights',
    label: 'Three-Point Lights',
    materials: Object.freeze([
      Object.freeze({ id: 'mat_rig_key_light', kind: 'emissive', color: '#fff4e0', roughness: 0.15 }),
      Object.freeze({ id: 'mat_rig_fill_light', kind: 'emissive', color: '#9ecbff', roughness: 0.2 }),
      Object.freeze({ id: 'mat_rig_rim_light', kind: 'emissive', color: '#d4b8ff', roughness: 0.2 }),
    ]),
    entities: Object.freeze([
      Object.freeze({
        id: 'rig_key_light',
        name: 'Key Light',
        prim: 'sphere',
        detail: 2,
        material: 'mat_rig_key_light',
        color: '#fff4e0',
        position: [8, 10, 8],
        scale: 0.35,
        light: { color: '#fff4e0', intensity: 2.2 },
      }),
      Object.freeze({
        id: 'rig_fill_light',
        name: 'Fill Light',
        prim: 'sphere',
        detail: 2,
        material: 'mat_rig_fill_light',
        color: '#9ecbff',
        position: [-9, 5, 6],
        scale: 0.3,
        light: { color: '#9ecbff', intensity: 1.1 },
      }),
      Object.freeze({
        id: 'rig_rim_light',
        name: 'Rim Light',
        prim: 'sphere',
        detail: 2,
        material: 'mat_rig_rim_light',
        color: '#d4b8ff',
        position: [0, 7, -10],
        scale: 0.3,
        light: { color: '#d4b8ff', intensity: 1.4 },
      }),
    ]),
  }),

  'orbit-showcase': Object.freeze({
    key: 'orbit-showcase',
    label: 'Orbit Showcase',
    materials: Object.freeze([
      Object.freeze({ id: 'mat_orbit_core', kind: 'emissive', color: '#ffd08a', roughness: 0.2 }),
      Object.freeze({ id: 'mat_orbit_ring', kind: 'lit', color: '#4fd1ff', roughness: 0.35 }),
      Object.freeze({ id: 'mat_orbit_sat_a', kind: 'lit', color: '#a78bfa', roughness: 0.55 }),
      Object.freeze({ id: 'mat_orbit_sat_b', kind: 'emissive', color: '#5efce8', roughness: 0.25 }),
    ]),
    entities: Object.freeze([
      Object.freeze({
        id: 'orbit_core',
        name: 'Showcase Core',
        prim: 'sphere',
        detail: 3,
        material: 'mat_orbit_core',
        color: '#ffd08a',
        position: [0, 0, 0],
        scale: 1.8,
        light: { color: '#ffd08a', intensity: 1.8 },
        behaviours: [{ type: 'spin', axis: [0, 1, 0], speed: 0.35 }],
      }),
      Object.freeze({
        id: 'orbit_ring',
        name: 'Showcase Ring',
        prim: 'torus',
        material: 'mat_orbit_ring',
        color: '#4fd1ff',
        position: [0, 0, 0],
        rotation: [0.35, 0, 0.2],
        scale: 3.4,
        behaviours: [{ type: 'spin', axis: [0, 1, 0], speed: 0.6 }],
      }),
      Object.freeze({
        id: 'orbit_sat_a',
        name: 'Orbiter Alpha',
        prim: 'sphere',
        detail: 2,
        material: 'mat_orbit_sat_a',
        color: '#a78bfa',
        position: [5.5, 0.4, 0],
        scale: 0.65,
        behaviours: [{ type: 'orbit', center: [0, 0.4, 0], axis: [0, 1, 0], speed: 0.8, phase: 0 }],
      }),
      Object.freeze({
        id: 'orbit_sat_b',
        name: 'Orbiter Beta',
        prim: 'box',
        material: 'mat_orbit_sat_b',
        color: '#5efce8',
        position: [-7.5, -0.6, 0],
        scale: [0.55, 0.55, 0.9],
        behaviours: [
          { type: 'orbit', center: [0, -0.6, 0], axis: [0, 1, 0], speed: 0.5, phase: 1.57 },
          { type: 'bob', axis: [0, 1, 0], amplitude: 0.35, speed: 1.4, phase: 0 },
        ],
      }),
    ]),
  }),

  'grid-arena': Object.freeze({
    key: 'grid-arena',
    label: 'Grid Arena',
    materials: Object.freeze([
      Object.freeze({ id: 'mat_arena_floor', kind: 'lit', color: '#2e3446', roughness: 0.8 }),
      Object.freeze({ id: 'mat_arena_pillar', kind: 'lit', color: '#4c566a', roughness: 0.65 }),
      Object.freeze({ id: 'mat_arena_ring', kind: 'emissive', color: '#5efce8', roughness: 0.2 }),
      Object.freeze({ id: 'mat_arena_lamp', kind: 'emissive', color: '#ffe7ba', roughness: 0.15 }),
    ]),
    entities: Object.freeze([
      Object.freeze({
        id: 'arena_floor',
        name: 'Arena Floor',
        prim: 'box',
        material: 'mat_arena_floor',
        color: '#2e3446',
        position: [0, -0.5, 0],
        scale: [24, 1, 24],
      }),
      Object.freeze({
        id: 'arena_pillar_ne',
        name: 'Pillar NE',
        prim: 'box',
        material: 'mat_arena_pillar',
        color: '#4c566a',
        position: [10, 2, 10],
        scale: [1.2, 4, 1.2],
      }),
      Object.freeze({
        id: 'arena_pillar_nw',
        name: 'Pillar NW',
        prim: 'box',
        material: 'mat_arena_pillar',
        color: '#4c566a',
        position: [-10, 2, 10],
        scale: [1.2, 4, 1.2],
      }),
      Object.freeze({
        id: 'arena_pillar_se',
        name: 'Pillar SE',
        prim: 'box',
        material: 'mat_arena_pillar',
        color: '#4c566a',
        position: [10, 2, -10],
        scale: [1.2, 4, 1.2],
      }),
      Object.freeze({
        id: 'arena_pillar_sw',
        name: 'Pillar SW',
        prim: 'box',
        material: 'mat_arena_pillar',
        color: '#4c566a',
        position: [-10, 2, -10],
        scale: [1.2, 4, 1.2],
      }),
      Object.freeze({
        id: 'arena_center_ring',
        name: 'Arena Center Ring',
        prim: 'torus',
        material: 'mat_arena_ring',
        color: '#5efce8',
        position: [0, 0.15, 0],
        rotation: [1.5708, 0, 0],
        scale: 3.2,
        behaviours: [{ type: 'spin', axis: [0, 0, 1], speed: 0.45 }],
      }),
      Object.freeze({
        id: 'arena_lamp_north',
        name: 'Arena Lamp North',
        prim: 'sphere',
        detail: 2,
        material: 'mat_arena_lamp',
        color: '#ffe7ba',
        position: [0, 10, 6],
        scale: 0.45,
        light: { color: '#ffe7ba', intensity: 1.6 },
      }),
      Object.freeze({
        id: 'arena_lamp_south',
        name: 'Arena Lamp South',
        prim: 'sphere',
        detail: 2,
        material: 'mat_arena_lamp',
        color: '#ffe7ba',
        position: [0, 10, -6],
        scale: 0.45,
        light: { color: '#ffe7ba', intensity: 1.6 },
      }),
    ]),
  }),
});

/**
 * Inserts a rig preset into a cloned Voidwright v1.0 worldSpec with guaranteed unique IDs.
 * Does not mutate the input worldSpec.
 * @param {object} worldSpec
 * @param {keyof typeof RIG_PRESETS} rigKey
 * @returns {{ worldSpec: object, addedIds: string[] }}
 */
export function insertRigPreset(worldSpec, rigKey) {
  if (!worldSpec || typeof worldSpec !== 'object' || Array.isArray(worldSpec)) {
    throw new TypeError('worldSpec must be a non-null object');
  }
  const rig = RIG_PRESETS[rigKey];
  if (!rig) {
    throw new Error(`Unknown rig preset: "${String(rigKey)}"`);
  }

  const next = deepClone(worldSpec);
  if (!Array.isArray(next.materials)) next.materials = [];
  if (!Array.isArray(next.entities)) next.entities = [];

  const usedMatIds = new Set(next.materials.map((m) => m?.id).filter((id) => typeof id === 'string'));
  const usedEntIds = new Set(next.entities.map((e) => e?.id).filter((id) => typeof id === 'string'));

  const matIdMap = new Map();
  for (const matSpec of rig.materials) {
    const uniqueMatId = allocateUniqueId(matSpec.id, usedMatIds);
    matIdMap.set(matSpec.id, uniqueMatId);
    const clonedMat = deepClone(matSpec);
    clonedMat.id = uniqueMatId;
    next.materials.push(clonedMat);
  }

  const entIdMap = new Map();
  for (const entSpec of rig.entities) {
    const uniqueEntId = allocateUniqueId(entSpec.id, usedEntIds);
    entIdMap.set(entSpec.id, uniqueEntId);
  }

  const addedIds = [];
  for (const entSpec of rig.entities) {
    const clonedEnt = deepClone(entSpec);
    const uniqueEntId = entIdMap.get(entSpec.id);
    clonedEnt.id = uniqueEntId;
    if (matIdMap.has(clonedEnt.material)) {
      clonedEnt.material = matIdMap.get(clonedEnt.material);
    }
    if (typeof clonedEnt.parent === 'string' && entIdMap.has(clonedEnt.parent)) {
      clonedEnt.parent = entIdMap.get(clonedEnt.parent);
    }
    next.entities.push(clonedEnt);
    addedIds.push(uniqueEntId);
  }

  return { worldSpec: next, addedIds };
}
