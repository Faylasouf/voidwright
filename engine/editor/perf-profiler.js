/**
 * Triangle hotspot analyzer and rolling UI/engine performance tracker for Voidwright.
 * Helps creators spot heavy meshes (> 25k tris) and measure UI/editor operation latency.
 *
 * Pure ES module, zero dependencies, Node-runnable.
 */

import { LIMITS } from '../world/validate.js';

export const HIGH_POLY_MESH_THRESHOLD = 25000;

/**
 * Estimates triangle count for a built-in primitive matching engine/world/validate.js.
 * @param {string} prim
 * @param {number | undefined} detail
 * @returns {number}
 */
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
 * Computes triangle count for a single mesh entry.
 * @param {Record<string, any>} mesh
 * @returns {number}
 */
function computeMeshTriangles(mesh) {
  if (!mesh || typeof mesh !== 'object') return 0;
  if (Array.isArray(mesh.indices) || ArrayBuffer.isView(mesh.indices)) {
    return Math.floor(mesh.indices.length / 3);
  }
  if (Array.isArray(mesh.positions) || ArrayBuffer.isView(mesh.positions)) {
    return Math.floor(mesh.positions.length / 9);
  }
  return 0;
}

/**
 * Analyzes per-entity and per-mesh triangle counts across a Voidwright worldSpec,
 * returning sorted hotspots and actionable optimization advice.
 *
 * @param {Record<string, any> | null | undefined} worldSpec
 * @returns {{
 *   totalTriangles: number,
 *   hotspots: Array<{ entityId: string, name: string, prim: string, triangles: number, percentOfScene: number }>,
 *   meshHotspots: Array<{ meshId: string, triangles: number, instances: number, totalTriangles: number, percentOfScene: number }>,
 *   advice: string[]
 * }}
 */
export function analyzeTriangleHotspots(worldSpec) {
  if (!worldSpec || typeof worldSpec !== 'object') {
    return { totalTriangles: 0, hotspots: [], meshHotspots: [], advice: [] };
  }

  const meshes = Array.isArray(worldSpec.meshes) ? worldSpec.meshes : [];
  const entities = Array.isArray(worldSpec.entities) ? worldSpec.entities : [];

  /** @type {Map<string, number>} */
  const meshTriMap = new Map();
  for (let i = 0; i < meshes.length; i += 1) {
    const mesh = meshes[i];
    if (mesh && typeof mesh === 'object' && typeof mesh.id === 'string' && mesh.id.length > 0) {
      meshTriMap.set(mesh.id, computeMeshTriangles(mesh));
    }
  }

  /** @type {Map<string, { meshId: string, triangles: number, instances: number, totalTriangles: number }>} */
  const meshUsage = new Map();
  /** @type {Array<{ entityId: string, name: string, prim: string, triangles: number, percentOfScene: number }>} */
  const hotspots = [];
  let totalTriangles = 0;

  for (let i = 0; i < entities.length; i += 1) {
    const ent = entities[i];
    if (!ent || typeof ent !== 'object') continue;
    const entityId = typeof ent.id === 'string' ? ent.id : `entity_${i}`;
    const name = typeof ent.name === 'string' && ent.name.length > 0 ? ent.name : entityId;
    const prim = typeof ent.prim === 'string' ? ent.prim : 'unknown';

    let triangles = 0;
    if (prim === 'mesh') {
      const meshId = typeof ent.mesh === 'string' ? ent.mesh : '';
      triangles = meshTriMap.get(meshId) || 0;
      if (meshId) {
        const entry = meshUsage.get(meshId);
        if (entry) {
          entry.instances += 1;
          entry.totalTriangles += triangles;
        } else {
          meshUsage.set(meshId, {
            meshId,
            triangles,
            instances: 1,
            totalTriangles: triangles,
          });
        }
      }
    } else {
      triangles = estimatePrimTriangles(prim, ent.detail);
    }

    totalTriangles += triangles;
    hotspots.push({ entityId, name, prim, triangles, percentOfScene: 0 });
  }

  for (let i = 0; i < hotspots.length; i += 1) {
    const h = hotspots[i];
    h.percentOfScene = totalTriangles > 0 ? Math.round((h.triangles / totalTriangles) * 1000) / 10 : 0;
  }

  hotspots.sort((a, b) => {
    if (b.triangles !== a.triangles) return b.triangles - a.triangles;
    return a.entityId.localeCompare(b.entityId);
  });

  const meshHotspots = Array.from(meshUsage.values())
    .map((m) => ({
      ...m,
      percentOfScene: totalTriangles > 0 ? Math.round((m.totalTriangles / totalTriangles) * 1000) / 10 : 0,
    }))
    .sort((a, b) => {
      if (b.totalTriangles !== a.totalTriangles) return b.totalTriangles - a.totalTriangles;
      return a.meshId.localeCompare(b.meshId);
    });

  /** @type {string[]} */
  const advice = [];

  // Flag any single mesh > 25,000 triangles (whether instanced or defined in worldSpec.meshes)
  const flaggedMeshes = new Set();
  for (let i = 0; i < meshHotspots.length; i += 1) {
    const mh = meshHotspots[i];
    if (mh.triangles > HIGH_POLY_MESH_THRESHOLD) {
      flaggedMeshes.add(mh.meshId);
      const instanceNote = mh.instances > 1 ? ` (instanced ${mh.instances}x = ${mh.totalTriangles} total tris)` : '';
      advice.push(
        `Mesh "${mh.meshId}" has ${mh.triangles} triangles${instanceNote}, exceeding the ${HIGH_POLY_MESH_THRESHOLD}-triangle threshold — decimate geometry or split into LODs.`
      );
    }
  }
  for (const [meshId, tris] of meshTriMap.entries()) {
    if (tris > HIGH_POLY_MESH_THRESHOLD && !flaggedMeshes.has(meshId)) {
      advice.push(
        `Unused mesh "${meshId}" has ${tris} triangles (> ${HIGH_POLY_MESH_THRESHOLD}) — remove it or decimate before referencing.`
      );
    }
  }

  if (totalTriangles > LIMITS.maxTotalTriangles) {
    advice.push(
      `Total scene triangle count (${totalTriangles}) exceeds hard limit (${LIMITS.maxTotalTriangles}) — reduce mesh detail or remove heavy assets.`
    );
  } else if (totalTriangles > LIMITS.recommendedTotalTriangles) {
    advice.push(
      `Total scene triangle count (${totalTriangles}) exceeds phone-first recommended budget (${LIMITS.recommendedTotalTriangles}) — consider optimizing top hotspots.`
    );
  }

  if (hotspots.length > 1 && totalTriangles > 10000 && hotspots[0].percentOfScene >= 60) {
    advice.push(
      `Entity "${hotspots[0].name}" (${hotspots[0].entityId}) accounts for ${hotspots[0].percentOfScene}% of all scene triangles — prioritize optimizing this asset first.`
    );
  }

  return { totalTriangles, hotspots, meshHotspots, advice };
}

/**
 * Returns high-resolution monotonic timestamp in milliseconds.
 * @returns {number}
 */
function nowMs() {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

/**
 * Creates a rolling performance tracker for UI and engine operations.
 *
 * @param {{ windowSize?: number }} [options]
 * @returns {{
 *   begin(label: string): void,
 *   end(label: string): number,
 *   getMetrics(): Record<string, { count: number, lastMs: number, avgMs: number, minMs: number, maxMs: number, totalMs: number }>,
 *   reset(label?: string): void
 * }}
 */
export function createUiPerfTracker(options = {}) {
  const windowSize =
    typeof options.windowSize === 'number' && Number.isFinite(options.windowSize) && options.windowSize >= 1
      ? Math.floor(options.windowSize)
      : 60;

  /** @type {Map<string, number>} */
  const activeStarts = new Map();
  /** @type {Map<string, { samples: number[], count: number, lastMs: number, totalMs: number }>} */
  const records = new Map();

  return {
    begin(label) {
      if (typeof label !== 'string' || label.length === 0) return;
      activeStarts.set(label, nowMs());
    },

    end(label) {
      if (typeof label !== 'string' || label.length === 0) return 0;
      const start = activeStarts.get(label);
      if (start === undefined) return 0;
      activeStarts.delete(label);
      const elapsed = Math.max(0, nowMs() - start);

      let rec = records.get(label);
      if (!rec) {
        rec = { samples: [], count: 0, lastMs: 0, totalMs: 0 };
        records.set(label, rec);
      }
      rec.count += 1;
      rec.lastMs = elapsed;
      rec.totalMs += elapsed;
      rec.samples.push(elapsed);
      if (rec.samples.length > windowSize) {
        rec.samples.shift();
      }
      return elapsed;
    },

    getMetrics() {
      /** @type {Record<string, { count: number, lastMs: number, avgMs: number, minMs: number, maxMs: number, totalMs: number }>} */
      const out = {};
      for (const [label, rec] of records.entries()) {
        let sum = 0;
        let min = Infinity;
        let max = 0;
        for (let i = 0; i < rec.samples.length; i += 1) {
          const s = rec.samples[i];
          sum += s;
          if (s < min) min = s;
          if (s > max) max = s;
        }
        const n = rec.samples.length;
        out[label] = {
          count: rec.count,
          lastMs: rec.lastMs,
          avgMs: n > 0 ? sum / n : 0,
          minMs: n > 0 ? min : 0,
          maxMs: n > 0 ? max : 0,
          totalMs: rec.totalMs,
        };
      }
      return out;
    },

    reset(label) {
      if (label !== undefined) {
        activeStarts.delete(label);
        records.delete(label);
      } else {
        activeStarts.clear();
        records.clear();
      }
    },
  };
}
