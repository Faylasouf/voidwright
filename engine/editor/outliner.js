/**
 * Hierarchical Scene Outliner tree builder and safe reparenting utilities.
 * Enforces Voidwright v1.0 hierarchy rules (no self-parent, no cycles, max parent depth 16).
 */

import { LIMITS } from '../world/validate.js';

/**
 * @typedef {{
 *   id: string,
 *   name: string,
 *   prim: string,
 *   parent: string | null,
 *   depth: number,
 *   hasChildren: boolean,
 *   collapsed: boolean,
 *   hasLight: boolean,
 *   hasBehaviour: boolean,
 *   matched: boolean,
 * }} OutlinerRow
 */

function cloneWorld(worldSpec) {
  if (typeof structuredClone === 'function') return structuredClone(worldSpec);
  return JSON.parse(JSON.stringify(worldSpec));
}

/**
 * Builds entity lookup and parent/child maps from a worldSpec.
 * @param {object} worldSpec
 */
function indexEntities(worldSpec) {
  const entities = Array.isArray(worldSpec?.entities) ? worldSpec.entities : [];
  /** @type {Map<string, object>} */
  const entityMap = new Map();
  /** @type {Map<string, string[]>} */
  const childrenMap = new Map();

  for (let i = 0; i < entities.length; i += 1) {
    const ent = entities[i];
    if (!ent || typeof ent.id !== 'string' || ent.id.length === 0) continue;
    entityMap.set(ent.id, ent);
    childrenMap.set(ent.id, []);
  }

  /** @type {string[]} */
  const roots = [];
  for (let i = 0; i < entities.length; i += 1) {
    const ent = entities[i];
    if (!ent || !entityMap.has(ent.id)) continue;
    const p = typeof ent.parent === 'string' && entityMap.has(ent.parent) && ent.parent !== ent.id
      ? ent.parent
      : null;
    if (p !== null) {
      childrenMap.get(p).push(ent.id);
    } else {
      roots.push(ent.id);
    }
  }

  return { entities, entityMap, childrenMap, roots };
}

/**
 * Builds a flat renderable outliner row list and `byId` map from a Voidwright worldSpec.
 * @param {object} worldSpec
 * @param {{ search?: string, primFilter?: string, collapsedIds?: Set<string> | Iterable<string> }} [options]
 * @returns {{ rows: OutlinerRow[], byId: Map<string, OutlinerRow> }}
 */
export function buildOutlinerTree(
  worldSpec,
  { search = '', primFilter = '', collapsedIds = new Set() } = {},
) {
  const { entityMap, childrenMap, roots } = indexEntities(worldSpec);
  const collapsedSet = collapsedIds instanceof Set ? collapsedIds : new Set(collapsedIds || []);
  const normSearch = typeof search === 'string' ? search.trim().toLowerCase() : '';
  const normPrim = typeof primFilter === 'string' ? primFilter.trim() : '';
  const isFiltering = normSearch.length > 0 || normPrim.length > 0;

  /** @type {Map<string, boolean>} */
  const directMatch = new Map();
  for (const [id, ent] of entityMap.entries()) {
    const displayName = typeof ent.name === 'string' && ent.name.length > 0 ? ent.name : id;
    const searchOk = normSearch.length === 0
      || displayName.toLowerCase().includes(normSearch)
      || id.toLowerCase().includes(normSearch);
    const primOk = normPrim.length === 0 || ent.prim === normPrim;
    directMatch.set(id, searchOk && primOk);
  }

  /** @type {Map<string, boolean>} */
  const subtreeHasMatch = new Map();
  /** @type {Set<string>} */
  const matchVisited = new Set();

  /**
   * Computes whether a node or any of its descendants matches the active filter.
   * @param {string} id
   * @returns {boolean}
   */
  function computeSubtreeMatch(id) {
    if (subtreeHasMatch.has(id)) return subtreeHasMatch.get(id);
    if (matchVisited.has(id)) return false;
    matchVisited.add(id);

    let matched = directMatch.get(id) === true;
    const kids = childrenMap.get(id) || [];
    for (let i = 0; i < kids.length; i += 1) {
      if (computeSubtreeMatch(kids[i])) {
        matched = true;
      }
    }
    subtreeHasMatch.set(id, matched);
    return matched;
  }

  for (const id of entityMap.keys()) {
    computeSubtreeMatch(id);
  }

  /** @type {OutlinerRow[]} */
  const rows = [];
  /** @type {Map<string, OutlinerRow>} */
  const byId = new Map();
  /** @type {Set<string>} */
  const visited = new Set();

  /**
   * Depth-first traversal emitting rows and populating `byId`.
   * @param {string} id
   * @param {number} depth
   * @param {boolean} visible
   */
  function visit(id, depth, visible) {
    if (visited.has(id)) return;
    visited.add(id);

    const ent = entityMap.get(id);
    const kids = childrenMap.get(id) || [];
    const hasChildren = kids.length > 0;
    const collapsed = hasChildren && collapsedSet.has(id);
    const parentId = typeof ent.parent === 'string' && entityMap.has(ent.parent) && ent.parent !== id
      ? ent.parent
      : null;

    /** @type {OutlinerRow} */
    const row = {
      id,
      name: typeof ent.name === 'string' && ent.name.length > 0 ? ent.name : id,
      prim: ent.prim,
      parent: parentId,
      depth,
      hasChildren,
      collapsed,
      hasLight: Boolean(ent.light),
      hasBehaviour: Array.isArray(ent.behaviours) && ent.behaviours.length > 0,
      matched: directMatch.get(id) === true,
    };

    byId.set(id, row);

    const includeRow = visible && (!isFiltering || subtreeHasMatch.get(id) === true);
    if (includeRow) {
      rows.push(row);
    }

    const childrenVisible = includeRow && (isFiltering || !collapsed);
    for (let i = 0; i < kids.length; i += 1) {
      visit(kids[i], depth + 1, childrenVisible);
    }
  }

  for (let i = 0; i < roots.length; i += 1) {
    visit(roots[i], 0, true);
  }

  // Also include any disconnected cycle members safely at depth 0
  for (const id of entityMap.keys()) {
    if (!visited.has(id)) {
      visit(id, 0, true);
    }
  }

  return { rows, byId };
}

/**
 * Validates whether `entityId` can be reparented under `newParentId`.
 * Returns `{ ok: true }` or `{ ok: false, error: string }`.
 * @param {object} worldSpec
 * @param {string} entityId
 * @param {string | null | undefined} newParentId
 * @returns {{ ok: true } | { ok: false, error: string }}
 */
function checkReparent(worldSpec, entityId, newParentId) {
  const { entityMap, childrenMap } = indexEntities(worldSpec);

  if (typeof entityId !== 'string' || !entityMap.has(entityId)) {
    return { ok: false, error: `Entity "${String(entityId)}" not found` };
  }

  // Reparenting to root (null / undefined / empty string)
  if (newParentId === null || newParentId === undefined || newParentId === '') {
    const height = computeSubtreeHeight(entityId, childrenMap, new Set());
    if (height > LIMITS.maxParentDepth) {
      return {
        ok: false,
        error: `Subtree height (${height}) exceeds max parent depth (${LIMITS.maxParentDepth})`,
      };
    }
    return { ok: true };
  }

  if (typeof newParentId !== 'string' || !entityMap.has(newParentId)) {
    return { ok: false, error: `Target parent "${String(newParentId)}" not found` };
  }

  if (entityId === newParentId) {
    return { ok: false, error: `Entity "${entityId}" cannot be parented to itself` };
  }

  // Walk upward from newParentId to detect cycles and measure ancestor depth
  const seen = new Set([entityId]);
  let curr = newParentId;
  let ancestorCount = 0;
  while (curr !== undefined && curr !== null) {
    if (seen.has(curr)) {
      return { ok: false, error: `Reparenting "${entityId}" under "${newParentId}" would create a cycle` };
    }
    seen.add(curr);
    ancestorCount += 1;
    const currEnt = entityMap.get(curr);
    const nextParent = currEnt && typeof currEnt.parent === 'string' && entityMap.has(currEnt.parent)
      ? currEnt.parent
      : null;
    curr = nextParent;
  }

  // ancestorCount is the new depth of entityId (e.g. root -> entityId has ancestorCount = 1)
  const subtreeHeight = computeSubtreeHeight(entityId, childrenMap, new Set());
  const resultingMaxDepth = ancestorCount + subtreeHeight;

  if (resultingMaxDepth > LIMITS.maxParentDepth) {
    return {
      ok: false,
      error: `Parent chain depth (${resultingMaxDepth}) exceeds max depth (${LIMITS.maxParentDepth})`,
    };
  }

  return { ok: true };
}

/**
 * Computes maximum edge height of the subtree rooted at `id` (0 for a leaf).
 * @param {string} id
 * @param {Map<string, string[]>} childrenMap
 * @param {Set<string>} visited
 * @returns {number}
 */
function computeSubtreeHeight(id, childrenMap, visited) {
  if (visited.has(id)) return 0;
  visited.add(id);
  const kids = childrenMap.get(id) || [];
  let maxChildHeight = 0;
  for (let i = 0; i < kids.length; i += 1) {
    const h = 1 + computeSubtreeHeight(kids[i], childrenMap, visited);
    if (h > maxChildHeight) maxChildHeight = h;
  }
  return maxChildHeight;
}

/**
 * Checks whether `entityId` can be safely reparented to `newParentId`
 * (guards against missing IDs, self-parenting, cycles, and exceeding max parent depth of 16).
 * @param {object} worldSpec
 * @param {string} entityId
 * @param {string | null | undefined} newParentId
 * @returns {boolean}
 */
export function canReparent(worldSpec, entityId, newParentId) {
  return checkReparent(worldSpec, entityId, newParentId).ok;
}

/**
 * Returns a new cloned `worldSpec` with `entityId` reparented under `newParentId` (or detached to root if null/undefined).
 * Returns `{ ok: false, error }` if the reparent operation is invalid.
 * @param {object} worldSpec
 * @param {string} entityId
 * @param {string | null | undefined} newParentId
 * @returns {{ ok: true, worldSpec: object } | { ok: false, error: string }}
 */
export function reparentEntity(worldSpec, entityId, newParentId) {
  const verdict = checkReparent(worldSpec, entityId, newParentId);
  if (!verdict.ok) {
    return verdict;
  }

  const nextWorld = cloneWorld(worldSpec);
  for (let i = 0; i < nextWorld.entities.length; i += 1) {
    const ent = nextWorld.entities[i];
    if (ent && ent.id === entityId) {
      if (newParentId === null || newParentId === undefined || newParentId === '') {
        delete ent.parent;
      } else {
        ent.parent = newParentId;
      }
      break;
    }
  }

  return { ok: true, worldSpec: nextWorld };
}
