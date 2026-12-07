/**
 * Live scene health and phone-first budget auditor for Voidwright v1.0 worlds.
 * Evaluates world specs against LIMITS from engine/world/validate.js and reports
 * utilization status, unused materials, unnamed entities, and validation errors.
 */

import { LIMITS, validateWorld } from '../world/validate.js';

export const AUDIT_THRESHOLDS = Object.freeze({
  warnRatio: 0.7,
  criticalRatio: 0.9,
});

/**
 * Estimates triangle count for a built-in primitive matching validate.js.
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
 * Classifies a metric count against its hard limit into 'ok' | 'warn' | 'critical'.
 * - ok: < 70%
 * - warn: 70%–90% (inclusive)
 * - critical: > 90% or over limit
 * @param {number} count
 * @param {number} max
 * @returns {{ count: number, max: number, ratio: number, percent: number, status: 'ok' | 'warn' | 'critical' }}
 */
function buildBudgetMetric(count, max) {
  const safeCount = Number.isFinite(count) && count > 0 ? count : 0;
  const ratio = max > 0 ? safeCount / max : 0;
  const percent = Math.round(ratio * 1000) / 10;
  /** @type {'ok' | 'warn' | 'critical'} */
  let status = 'ok';
  if (ratio > AUDIT_THRESHOLDS.criticalRatio || safeCount > max) {
    status = 'critical';
  } else if (ratio >= AUDIT_THRESHOLDS.warnRatio) {
    status = 'warn';
  }
  return { count: safeCount, max, ratio, percent, status };
}

/**
 * Computes maximum parent hierarchy depth across entities while safely guarding against cycles.
 * A root entity (no parent) has depth 0; a direct child has depth 1.
 * @param {unknown[]} entities
 * @returns {number}
 */
function computeMaxHierarchyDepth(entities) {
  const parentMap = new Map();
  for (let i = 0; i < entities.length; i += 1) {
    const ent = entities[i];
    if (ent && typeof ent === 'object' && typeof ent.id === 'string' && ent.id.length > 0) {
      if (typeof ent.parent === 'string' && ent.parent.length > 0) {
        parentMap.set(ent.id, ent.parent);
      }
    }
  }

  let maxDepth = 0;
  for (const [childId, initialParent] of parentMap.entries()) {
    const seen = new Set([childId]);
    let curr = initialParent;
    let depth = 0;
    while (curr !== undefined) {
      if (seen.has(curr)) {
        // Cycle detected; cap at maxParentDepth + 1 so it flags critical.
        depth = LIMITS.maxParentDepth + 1;
        break;
      }
      seen.add(curr);
      depth += 1;
      curr = parentMap.get(curr);
    }
    if (depth > maxDepth) maxDepth = depth;
  }
  return maxDepth;
}

/**
 * Audits a Voidwright v1.0 world spec against phone-first budgets and hygiene checks.
 * @param {unknown} worldSpec
 * @returns {{
 *   ok: boolean,
 *   overallStatus: 'ok' | 'warn' | 'critical',
 *   validationErrors: string[],
 *   metrics: {
 *     entities: { count: number, max: number, ratio: number, percent: number, status: 'ok' | 'warn' | 'critical' },
 *     triangles: { count: number, max: number, ratio: number, percent: number, status: 'ok' | 'warn' | 'critical' },
 *     lights: { count: number, max: number, ratio: number, percent: number, status: 'ok' | 'warn' | 'critical' },
 *     stars: { count: number, max: number, ratio: number, percent: number, status: 'ok' | 'warn' | 'critical' },
 *     maxHierarchyDepth: { count: number, max: number, ratio: number, percent: number, status: 'ok' | 'warn' | 'critical' },
 *     materials: number,
 *     unusedMaterials: string[],
 *     unnamedEntities: string[],
 *   },
 *   issues: Array<{ severity: 'info' | 'warn' | 'critical', code: string, message: string, targetId?: string }>
 * }}
 */
export function auditWorld(worldSpec) {
  const validation = validateWorld(worldSpec);
  const spec = worldSpec && typeof worldSpec === 'object' && !Array.isArray(worldSpec) ? worldSpec : {};

  const entitiesArr = Array.isArray(spec.entities) ? spec.entities : [];
  const materialsArr = Array.isArray(spec.materials) ? spec.materials : [];
  const meshesArr = Array.isArray(spec.meshes) ? spec.meshes : [];

  // Map custom mesh IDs to triangle counts
  const meshTriangles = new Map();
  for (let i = 0; i < meshesArr.length; i += 1) {
    const mesh = meshesArr[i];
    if (mesh && typeof mesh === 'object' && typeof mesh.id === 'string' && mesh.id.length > 0) {
      const tris = Array.isArray(mesh.indices) ? Math.floor(mesh.indices.length / 3) : 0;
      meshTriangles.set(mesh.id, tris);
    }
  }

  let totalTriangles = 0;
  let totalLights = 0;
  const usedMaterials = new Set();
  /** @type {string[]} */
  const unnamedEntities = [];

  for (let i = 0; i < entitiesArr.length; i += 1) {
    const ent = entitiesArr[i];
    if (!ent || typeof ent !== 'object') continue;

    if (ent.prim === 'mesh') {
      if (typeof ent.mesh === 'string' && meshTriangles.has(ent.mesh)) {
        totalTriangles += meshTriangles.get(ent.mesh);
      }
    } else if (typeof ent.prim === 'string') {
      totalTriangles += estimatePrimTriangles(ent.prim, ent.detail);
    }

    if (ent.light && typeof ent.light === 'object') {
      totalLights += 1;
    }

    if (typeof ent.material === 'string' && ent.material.length > 0) {
      usedMaterials.add(ent.material);
    }

    if (typeof ent.name !== 'string' || ent.name.trim().length === 0) {
      const entId = typeof ent.id === 'string' && ent.id.length > 0 ? ent.id : `entities[${i}]`;
      unnamedEntities.push(entId);
    }
  }

  /** @type {string[]} */
  const unusedMaterials = [];
  for (let i = 0; i < materialsArr.length; i += 1) {
    const mat = materialsArr[i];
    if (mat && typeof mat === 'object' && typeof mat.id === 'string' && mat.id.length > 0) {
      if (!usedMaterials.has(mat.id)) {
        unusedMaterials.push(mat.id);
      }
    }
  }

  const rawStars = spec.stars && typeof spec.stars === 'object' && Number.isFinite(spec.stars.count)
    ? Math.max(0, spec.stars.count)
    : 0;
  const hierarchyDepth = computeMaxHierarchyDepth(entitiesArr);

  const metrics = {
    entities: buildBudgetMetric(entitiesArr.length, LIMITS.maxEntities),
    triangles: buildBudgetMetric(totalTriangles, LIMITS.maxTotalTriangles),
    lights: buildBudgetMetric(totalLights, LIMITS.maxLights),
    stars: buildBudgetMetric(rawStars, LIMITS.maxStars),
    maxHierarchyDepth: buildBudgetMetric(hierarchyDepth, LIMITS.maxParentDepth),
    materials: materialsArr.length,
    unusedMaterials,
    unnamedEntities,
  };

  /** @type {Array<{ severity: 'info' | 'warn' | 'critical', code: string, message: string, targetId?: string }>} */
  const issues = [];

  for (let i = 0; i < validation.errors.length; i += 1) {
    issues.push({
      severity: 'critical',
      code: 'validation-error',
      message: validation.errors[i],
    });
  }

  const budgetEntries = [
    ['entities', 'Entities', metrics.entities],
    ['triangles', 'Triangles', metrics.triangles],
    ['lights', 'Lights', metrics.lights],
    ['stars', 'Stars', metrics.stars],
    ['maxHierarchyDepth', 'Hierarchy depth', metrics.maxHierarchyDepth],
  ];

  let hasCriticalBudget = false;
  let hasWarnBudget = false;

  for (let i = 0; i < budgetEntries.length; i += 1) {
    const [key, label, metric] = budgetEntries[i];
    if (metric.status === 'critical') {
      hasCriticalBudget = true;
      issues.push({
        severity: 'critical',
        code: `budget-${key}`,
        message: `${label} at ${metric.count}/${metric.max} (${metric.percent}%) exceeds critical threshold (>90%)`,
      });
    } else if (metric.status === 'warn') {
      hasWarnBudget = true;
      issues.push({
        severity: 'warn',
        code: `budget-${key}`,
        message: `${label} at ${metric.count}/${metric.max} (${metric.percent}%) is approaching budget limit (70–90%)`,
      });
    }
  }

  for (let i = 0; i < unusedMaterials.length; i += 1) {
    issues.push({
      severity: 'warn',
      code: 'unused-material',
      targetId: unusedMaterials[i],
      message: `Material "${unusedMaterials[i]}" is not referenced by any entity`,
    });
  }

  for (let i = 0; i < unnamedEntities.length; i += 1) {
    issues.push({
      severity: 'info',
      code: 'unnamed-entity',
      targetId: unnamedEntities[i],
      message: `Entity "${unnamedEntities[i]}" has no display name`,
    });
  }

  /** @type {'ok' | 'warn' | 'critical'} */
  let overallStatus = 'ok';
  if (!validation.ok || hasCriticalBudget) {
    overallStatus = 'critical';
  } else if (hasWarnBudget || unusedMaterials.length > 0 || validation.warnings.length > 0) {
    overallStatus = 'warn';
  }

  return {
    ok: validation.ok,
    overallStatus,
    validationErrors: validation.errors.slice(),
    metrics,
    issues,
  };
}
