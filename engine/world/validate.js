/**
 * Pure-data Voidwright world source (`*.world.json`) validator.
 * Enforces all hard limits and rules from docs/modules/world/validation-limits.md.
 * Never silently truncates; returns { ok, errors, warnings, stats }.
 */

export const SUPPORTED_MAJOR = 1;

export const LIMITS = Object.freeze({
  maxCompiledBytes: 4 * 1024 * 1024,
  recommendedCompiledBytes: 1024 * 1024,
  maxEntities: 4096,
  recommendedEntities: 500,
  maxMeshes: 256,
  recommendedMeshes: 32,
  maxVerticesPerMesh: 65535,
  recommendedVerticesPerMesh: 10000,
  maxTotalTriangles: 300000,
  recommendedTotalTriangles: 120000,
  maxStars: 20000,
  recommendedStars: 6000,
  maxLights: 8,
  recommendedLights: 4,
  maxBehaviours: 4096,
  maxStringLength: 128,
  maxParentDepth: 16,
});

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const VERSION_RE = /^(\d+)\.(\d+)$/;
const VALID_PRIMS = new Set(['sphere', 'box', 'torus', 'mesh']);
const VALID_MAT_KINDS = new Set(['lit', 'emissive']);
const VALID_BEHAVIOURS = new Set(['spin', 'orbit', 'bob']);
const VALID_TIERS = new Set(['low', 'medium', 'high']);

function estimatePrimTriangles(prim, detail) {
  if (prim === 'box') return 12;
  if (prim === 'torus') return 288;
  if (prim === 'sphere') {
    const d = Number.isInteger(detail) ? Math.max(1, Math.min(4, detail)) : 3;
    const segs = d === 1 ? 4 : d === 2 ? 8 : d === 3 ? 16 : 24;
    return 6 * segs * segs * 2;
  }
  return 0;
}

/**
 * Validates a parsed `*.world.json` object against all v1 rules and limits.
 * @param {unknown} world Parsed JSON object.
 * @returns {{ ok: boolean, errors: string[], warnings: string[], stats: { entities: number, meshes: number, triangles: number, stars: number, lights: number, behaviours: number } }}
 */
export function validateWorld(world) {
  const errors = [];
  const warnings = [];
  const stats = {
    entities: 0,
    meshes: 0,
    triangles: 0,
    stars: 0,
    lights: 0,
    behaviours: 0,
  };

  function err(message) {
    errors.push(message);
  }

  function warn(message) {
    warnings.push(message);
  }

  function checkFiniteNumber(value, path) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      err(`${path} must be a finite number`);
      return false;
    }
    return true;
  }

  function checkVec3(value, path) {
    if (!Array.isArray(value) || value.length !== 3) {
      err(`${path} must be a 3-element array of finite numbers`);
      return false;
    }
    let valid = true;
    for (let i = 0; i < 3; i += 1) {
      if (!checkFiniteNumber(value[i], `${path}[${i}]`)) valid = false;
    }
    return valid;
  }

  function checkColor(value, path) {
    if (typeof value !== 'string' || !HEX_COLOR_RE.test(value)) {
      err(`${path} must be a #rrggbb hex colour`);
      return false;
    }
    return true;
  }

  function checkString(value, path, required = false) {
    if (value === undefined) {
      if (required) err(`${path} is required`);
      return !required;
    }
    if (typeof value !== 'string') {
      err(`${path} must be a string`);
      return false;
    }
    if (value.length > LIMITS.maxStringLength) {
      err(`${path} exceeds max string length (${LIMITS.maxStringLength})`);
      return false;
    }
    return true;
  }

  if (!world || typeof world !== 'object' || Array.isArray(world)) {
    err('World root must be a JSON object');
    return { ok: false, errors, warnings, stats };
  }

  // format & version
  if (world.format !== 'voidwright-world') {
    err(`format must be "voidwright-world" (got ${JSON.stringify(world.format)})`);
  }
  if (typeof world.version !== 'string' || !VERSION_RE.test(world.version)) {
    err(`version must be a "major.minor" string (got ${JSON.stringify(world.version)})`);
  } else {
    const major = Number(VERSION_RE.exec(world.version)[1]);
    if (major > SUPPORTED_MAJOR) {
      err(`Unsupported world major version ${major} (engine supports up to ${SUPPORTED_MAJOR}.x)`);
    }
  }

  // meta (optional)
  if (world.meta !== undefined) {
    if (!world.meta || typeof world.meta !== 'object' || Array.isArray(world.meta)) {
      err('meta must be an object');
    } else {
      const m = world.meta;
      checkString(m.name, 'meta.name');
      checkString(m.author, 'meta.author');
      checkString(m.description, 'meta.description');
      checkString(m.worldId, 'meta.worldId');
      checkString(m.version, 'meta.version');
      checkString(m.authorId, 'meta.authorId');
      checkString(m.license, 'meta.license');
      checkString(m.engineMin, 'meta.engineMin');
      if (m.recommendedTier !== undefined && !VALID_TIERS.has(m.recommendedTier)) {
        err(`meta.recommendedTier must be low, medium, or high`);
      }
      if (m.tags !== undefined) {
        if (!Array.isArray(m.tags)) err('meta.tags must be an array');
        else {
          for (let i = 0; i < m.tags.length; i += 1) checkString(m.tags[i], `meta.tags[${i}]`, true);
        }
      }
    }
  }

  // sky
  if (!world.sky || typeof world.sky !== 'object') {
    err('sky object is required');
  } else {
    checkFiniteNumber(world.sky.seed, 'sky.seed');
    checkColor(world.sky.baseColor, 'sky.baseColor');
    if (world.sky.nebula !== undefined) {
      const neb = world.sky.nebula;
      if (!neb || typeof neb !== 'object') {
        err('sky.nebula must be an object');
      } else {
        if (!Array.isArray(neb.colors) || neb.colors.length === 0) {
          err('sky.nebula.colors must be a non-empty array');
        } else {
          for (let i = 0; i < neb.colors.length; i += 1) {
            checkColor(neb.colors[i], `sky.nebula.colors[${i}]`);
          }
        }
        checkFiniteNumber(neb.density, 'sky.nebula.density');
        checkFiniteNumber(neb.scale, 'sky.nebula.scale');
      }
    }
  }

  // stars
  if (!world.stars || typeof world.stars !== 'object') {
    err('stars object is required');
  } else {
    const st = world.stars;
    checkFiniteNumber(st.seed, 'stars.seed');
    if (checkFiniteNumber(st.count, 'stars.count')) {
      if (!Number.isInteger(st.count) || st.count < 0) err('stars.count must be a non-negative integer');
      else if (st.count > LIMITS.maxStars) err(`stars.count (${st.count}) exceeds max (${LIMITS.maxStars})`);
      else {
        stats.stars = st.count;
        if (st.count > LIMITS.recommendedStars) warn(`stars.count (${st.count}) exceeds recommended (${LIMITS.recommendedStars})`);
      }
    }
    const minOk = checkFiniteNumber(st.minRadius, 'stars.minRadius');
    const maxOk = checkFiniteNumber(st.maxRadius, 'stars.maxRadius');
    if (minOk && maxOk && st.minRadius >= st.maxRadius) {
      err('stars.minRadius must be less than stars.maxRadius');
    }
    checkFiniteNumber(st.size, 'stars.size');
    if (!Array.isArray(st.palette) || st.palette.length === 0) {
      err('stars.palette must be a non-empty array');
    } else {
      for (let i = 0; i < st.palette.length; i += 1) {
        checkColor(st.palette[i], `stars.palette[${i}]`);
      }
    }
  }

  // materials
  const materialIds = new Set();
  if (!Array.isArray(world.materials)) {
    err('materials must be an array');
  } else {
    for (let i = 0; i < world.materials.length; i += 1) {
      const mat = world.materials[i];
      const prefix = `materials[${i}]`;
      if (!mat || typeof mat !== 'object') {
        err(`${prefix} must be an object`);
        continue;
      }
      if (checkString(mat.id, `${prefix}.id`, true)) {
        if (mat.id.length === 0) err(`${prefix}.id must not be empty`);
        else if (materialIds.has(mat.id)) err(`Duplicate material id "${mat.id}"`);
        else materialIds.add(mat.id);
      }
      if (!VALID_MAT_KINDS.has(mat.kind)) {
        err(`${prefix}.kind must be "lit" or "emissive"`);
      }
      checkColor(mat.color, `${prefix}.color`);
      if (mat.roughness !== undefined && checkFiniteNumber(mat.roughness, `${prefix}.roughness`)) {
        if (mat.roughness < 0 || mat.roughness > 1) err(`${prefix}.roughness must be in [0, 1]`);
      }
    }
  }

  // meshes
  const meshTriangles = new Map();
  if (!Array.isArray(world.meshes)) {
    err('meshes must be an array');
  } else {
    stats.meshes = world.meshes.length;
    if (world.meshes.length > LIMITS.maxMeshes) {
      err(`meshes count (${world.meshes.length}) exceeds max (${LIMITS.maxMeshes})`);
    } else if (world.meshes.length > LIMITS.recommendedMeshes) {
      warn(`meshes count (${world.meshes.length}) exceeds recommended (${LIMITS.recommendedMeshes})`);
    }
    for (let i = 0; i < world.meshes.length; i += 1) {
      const mesh = world.meshes[i];
      const prefix = `meshes[${i}]`;
      if (!mesh || typeof mesh !== 'object') {
        err(`${prefix} must be an object`);
        continue;
      }
      let idValid = false;
      if (checkString(mesh.id, `${prefix}.id`, true)) {
        if (mesh.id.length === 0) err(`${prefix}.id must not be empty`);
        else if (meshTriangles.has(mesh.id)) err(`Duplicate mesh id "${mesh.id}"`);
        else idValid = true;
      }
      if (!Array.isArray(mesh.positions) || mesh.positions.length === 0 || mesh.positions.length % 3 !== 0) {
        err(`${prefix}.positions must be a non-empty array whose length is a multiple of 3`);
      } else {
        const vCount = mesh.positions.length / 3;
        if (vCount > LIMITS.maxVerticesPerMesh) {
          err(`${prefix} vertex count (${vCount}) exceeds max (${LIMITS.maxVerticesPerMesh})`);
        } else if (vCount > LIMITS.recommendedVerticesPerMesh) {
          warn(`${prefix} vertex count (${vCount}) exceeds recommended (${LIMITS.recommendedVerticesPerMesh})`);
        }
        for (let p = 0; p < mesh.positions.length; p += 1) {
          if (!Number.isFinite(mesh.positions[p])) {
            err(`${prefix}.positions[${p}] must be a finite number`);
            break;
          }
        }
      }
      let triCount = 0;
      if (!Array.isArray(mesh.indices) || mesh.indices.length === 0 || mesh.indices.length % 3 !== 0) {
        err(`${prefix}.indices must be a non-empty array whose length is a multiple of 3`);
      } else {
        const vCount = Array.isArray(mesh.positions) ? mesh.positions.length / 3 : 0;
        triCount = mesh.indices.length / 3;
        for (let k = 0; k < mesh.indices.length; k += 1) {
          const idx = mesh.indices[k];
          if (!Number.isInteger(idx) || idx < 0 || idx >= vCount) {
            err(`${prefix}.indices[${k}] out of vertex range`);
            break;
          }
        }
      }
      if (idValid) meshTriangles.set(mesh.id, triCount);
    }
  }

  // entities
  const entityIds = new Set();
  const parentRefs = new Map();
  if (!Array.isArray(world.entities)) {
    err('entities must be an array');
  } else {
    stats.entities = world.entities.length;
    if (world.entities.length > LIMITS.maxEntities) {
      err(`entities count (${world.entities.length}) exceeds max (${LIMITS.maxEntities})`);
    } else if (world.entities.length > LIMITS.recommendedEntities) {
      warn(`entities count (${world.entities.length}) exceeds recommended (${LIMITS.recommendedEntities})`);
    }

    for (let i = 0; i < world.entities.length; i += 1) {
      const ent = world.entities[i];
      const prefix = `entities[${i}]`;
      if (!ent || typeof ent !== 'object') {
        err(`${prefix} must be an object`);
        continue;
      }

      let idOk = false;
      if (checkString(ent.id, `${prefix}.id`, true)) {
        if (ent.id.length === 0) err(`${prefix}.id must not be empty`);
        else if (entityIds.has(ent.id)) err(`Duplicate entity id "${ent.id}"`);
        else {
          entityIds.add(ent.id);
          idOk = true;
        }
      }
      checkString(ent.name, `${prefix}.name`);

      if (!VALID_PRIMS.has(ent.prim)) {
        err(`${prefix}.prim must be one of sphere, box, torus, mesh`);
      } else if (ent.prim === 'mesh') {
        if (typeof ent.mesh !== 'string' || !meshTriangles.has(ent.mesh)) {
          err(`${prefix}.mesh reference "${ent.mesh}" does not resolve`);
        } else {
          stats.triangles += meshTriangles.get(ent.mesh);
        }
      } else {
        stats.triangles += estimatePrimTriangles(ent.prim, ent.detail);
      }

      if (typeof ent.material !== 'string' || !materialIds.has(ent.material)) {
        err(`${prefix}.material reference "${ent.material}" does not resolve`);
      }

      if (ent.color !== undefined) checkColor(ent.color, `${prefix}.color`);
      checkVec3(ent.position, `${prefix}.position`);

      if (ent.rotation !== undefined) {
        if (!Array.isArray(ent.rotation) || (ent.rotation.length !== 3 && ent.rotation.length !== 4)) {
          err(`${prefix}.rotation must be a 3- or 4-element array`);
        } else {
          for (let r = 0; r < ent.rotation.length; r += 1) {
            checkFiniteNumber(ent.rotation[r], `${prefix}.rotation[${r}]`);
          }
        }
      }

      if (ent.scale !== undefined) {
        if (typeof ent.scale === 'number') {
          checkFiniteNumber(ent.scale, `${prefix}.scale`);
        } else {
          checkVec3(ent.scale, `${prefix}.scale`);
        }
      }

      if (ent.parent !== undefined && ent.parent !== null) {
        if (checkString(ent.parent, `${prefix}.parent`, true) && idOk) {
          parentRefs.set(ent.id, ent.parent);
        }
      }

      if (ent.light !== undefined) {
        if (!ent.light || typeof ent.light !== 'object') {
          err(`${prefix}.light must be an object`);
        } else {
          stats.lights += 1;
          checkColor(ent.light.color, `${prefix}.light.color`);
          checkFiniteNumber(ent.light.intensity, `${prefix}.light.intensity`);
        }
      }

      if (ent.behaviours !== undefined) {
        if (!Array.isArray(ent.behaviours)) {
          err(`${prefix}.behaviours must be an array`);
        } else {
          for (let b = 0; b < ent.behaviours.length; b += 1) {
            const bh = ent.behaviours[b];
            const bPrefix = `${prefix}.behaviours[${b}]`;
            stats.behaviours += 1;
            if (!bh || typeof bh !== 'object') {
              err(`${bPrefix} must be an object`);
              continue;
            }
            if (!VALID_BEHAVIOURS.has(bh.type)) {
              err(`${bPrefix}.type "${bh.type}" is not in closed set (spin, orbit, bob)`);
              continue;
            }
            if (bh.axis !== undefined) checkVec3(bh.axis, `${bPrefix}.axis`);
            if (bh.center !== undefined) checkVec3(bh.center, `${bPrefix}.center`);
            if (bh.speed !== undefined) checkFiniteNumber(bh.speed, `${bPrefix}.speed`);
            if (bh.phase !== undefined) checkFiniteNumber(bh.phase, `${bPrefix}.phase`);
            if (bh.amplitude !== undefined) checkFiniteNumber(bh.amplitude, `${bPrefix}.amplitude`);
          }
        }
      }
    }

    // Resolve parent references, cycles, and depth <= 16
    for (const [childId, parentId] of parentRefs.entries()) {
      if (!entityIds.has(parentId)) {
        err(`Entity "${childId}" references unknown parent "${parentId}"`);
        continue;
      }
      const seen = new Set([childId]);
      let curr = parentId;
      let depth = 1;
      while (curr !== undefined) {
        if (seen.has(curr)) {
          err(`Parent cycle detected involving entity "${childId}"`);
          break;
        }
        seen.add(curr);
        if (depth > LIMITS.maxParentDepth) {
          err(`Parent chain for entity "${childId}" exceeds max depth (${LIMITS.maxParentDepth})`);
          break;
        }
        curr = parentRefs.get(curr);
        depth += 1;
      }
    }
  }

  // Aggregate limits
  if (stats.lights > LIMITS.maxLights) {
    err(`lights count (${stats.lights}) exceeds max (${LIMITS.maxLights})`);
  } else if (stats.lights > LIMITS.recommendedLights) {
    warn(`lights count (${stats.lights}) exceeds recommended (${LIMITS.recommendedLights})`);
  }

  if (stats.behaviours > LIMITS.maxBehaviours) {
    err(`behaviours count (${stats.behaviours}) exceeds max (${LIMITS.maxBehaviours})`);
  }

  if (stats.triangles > LIMITS.maxTotalTriangles) {
    err(`total visible triangles (${stats.triangles}) exceeds max (${LIMITS.maxTotalTriangles})`);
  } else if (stats.triangles > LIMITS.recommendedTotalTriangles) {
    warn(`total visible triangles (${stats.triangles}) exceeds recommended (${LIMITS.recommendedTotalTriangles})`);
  }

  return { ok: errors.length === 0, errors, warnings, stats };
}

/**
 * Validates a world and throws an Error listing all validation failures if invalid.
 * @param {unknown} world
 */
export function assertValidWorld(world) {
  const result = validateWorld(world);
  if (!result.ok) {
    throw new Error(`Invalid world:\n- ${result.errors.join('\n- ')}`);
  }
  return result;
}
