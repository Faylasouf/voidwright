/**
 * Unity-style Inter-Object Communication & Gameplay Helper for Voidwright.
 * Provides synchronous per-entity messaging, scene-wide broadcasts, entity
 * lookup by name/tag, and spatial distance/proximity queries.
 *
 * Plain ES module, zero dependencies, pure Node-runnable, deterministic.
 */

/**
 * Resolves the world-space [x, y, z] position of an entity from the live SoA
 * runtime `scene` (falling back to `worldSpec.entities` when absent).
 *
 * @param {object | null | undefined} scene
 * @param {Map<string, object>} entityById
 * @param {string} entityId
 * @returns {[number, number, number] | null}
 */
function resolveWorldPosition(scene, entityById, entityId) {
  if (typeof entityId !== 'string' || entityId.length === 0) return null;

  if (scene && scene.entityIndexById && typeof scene.entityIndexById.get === 'function') {
    const idx = scene.entityIndexById.get(entityId);
    if (idx !== undefined && idx >= 0) {
      const off = idx * 3;
      const arr = (scene.worldPosition && scene.worldPosition.length >= off + 3)
        ? scene.worldPosition
        : scene.position;
      if (arr && arr.length >= off + 3) {
        return [arr[off], arr[off + 1], arr[off + 2]];
      }
    }
  }

  const specEnt = entityById.get(entityId);
  if (specEnt && Array.isArray(specEnt.position) && specEnt.position.length >= 3) {
    const [x, y, z] = specEnt.position;
    if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
      return [x, y, z];
    }
  }

  return null;
}

/**
 * Checks whether a `worldSpec` entity carries the requested tag via either
 * `entity.tag` (string) or `entity.tags` (string[]).
 *
 * @param {object} entity
 * @param {string} tag
 * @returns {boolean}
 */
function entityHasTag(entity, tag) {
  if (!entity || typeof entity !== 'object') return false;
  if (typeof entity.tag === 'string' && entity.tag === tag) return true;
  if (Array.isArray(entity.tags)) {
    for (let i = 0; i < entity.tags.length; i += 1) {
      if (entity.tags[i] === tag) return true;
    }
  }
  return false;
}

/**
 * Creates a Unity-style inter-object messaging bus and spatial query context
 * bound to a Voidwright `scene` and `worldSpec`.
 *
 * @param {object | null | undefined} scene Runtime SoA scene from `buildScene(worldSpec)`.
 * @param {object | null | undefined} worldSpec World specification containing `entities`.
 * @param {{
 *   onError?: (info: { entityId: string, eventName: string, error: Error }) => void,
 * }} [options]
 * @returns {{
 *   onMessage: (entityId: string, eventName: string, handler: (payload: unknown, meta: { targetId: string, eventName: string, broadcast: boolean }) => void) => () => void,
 *   sendMessage: (targetId: string, eventName: string, payload?: unknown) => number,
 *   broadcast: (eventName: string, payload?: unknown) => number,
 *   findEntityByName: (name: string) => string | null,
 *   findEntitiesByTag: (tag: string) => string[],
 *   getDistance: (idA: string, idB: string) => number,
 *   getNearbyEntities: (originId: string, radius: number, filter?: { tag?: string }) => Array<{ id: string, distance: number }>,
 *   clear: () => void,
 * }}
 */
export function createScriptWorldContext(scene, worldSpec, options = {}) {
  const onError = typeof options.onError === 'function' ? options.onError : null;

  /** @type {Map<string, Map<string, Set<Function>>>} eventName -> (entityId -> Set<handler>) */
  const listenersByEvent = new Map();

  /** @type {Map<string, object>} */
  const entityById = new Map();
  /** @type {Array<object>} */
  const specEntities = (worldSpec && Array.isArray(worldSpec.entities)) ? worldSpec.entities : [];

  for (let i = 0; i < specEntities.length; i += 1) {
    const ent = specEntities[i];
    if (ent && typeof ent.id === 'string' && ent.id.length > 0) {
      entityById.set(ent.id, ent);
    }
  }

  /**
   * Registers a message listener for `(entityId, eventName)` and returns an
   * idempotent unsubscribe function.
   *
   * @param {string} entityId
   * @param {string} eventName
   * @param {(payload: unknown, meta: { targetId: string, eventName: string, broadcast: boolean }) => void} handler
   * @returns {() => void}
   */
  function onMessage(entityId, eventName, handler) {
    if (
      typeof entityId !== 'string' || entityId.length === 0
      || typeof eventName !== 'string' || eventName.length === 0
      || typeof handler !== 'function'
    ) {
      return () => {};
    }

    let byEntity = listenersByEvent.get(eventName);
    if (!byEntity) {
      byEntity = new Map();
      listenersByEvent.set(eventName, byEntity);
    }

    let handlers = byEntity.get(entityId);
    if (!handlers) {
      handlers = new Set();
      byEntity.set(entityId, handlers);
    }

    handlers.add(handler);

    let active = true;
    return function unsubscribe() {
      if (!active) return;
      active = false;
      const currentByEntity = listenersByEvent.get(eventName);
      if (!currentByEntity) return;
      const currentHandlers = currentByEntity.get(entityId);
      if (!currentHandlers) return;
      currentHandlers.delete(handler);
      if (currentHandlers.size === 0) {
        currentByEntity.delete(entityId);
      }
      if (currentByEntity.size === 0) {
        listenersByEvent.delete(eventName);
      }
    };
  }

  /**
   * Synchronously delivers `payload` to all handlers registered on `targetId`
   * for `eventName`. Handler errors are caught and isolated so one script
   * never crashes another.
   *
   * @param {string} targetId
   * @param {string} eventName
   * @param {unknown} [payload]
   * @returns {number} Number of handlers invoked.
   */
  function sendMessage(targetId, eventName, payload) {
    if (typeof targetId !== 'string' || typeof eventName !== 'string') return 0;
    const byEntity = listenersByEvent.get(eventName);
    if (!byEntity) return 0;
    const handlers = byEntity.get(targetId);
    if (!handlers || handlers.size === 0) return 0;

    const snapshot = Array.from(handlers);
    const meta = Object.freeze({ targetId, eventName, broadcast: false });
    let delivered = 0;

    for (let i = 0; i < snapshot.length; i += 1) {
      delivered += 1;
      try {
        snapshot[i](payload, meta);
      } catch (err) {
        if (onError) {
          onError({
            entityId: targetId,
            eventName,
            error: err instanceof Error ? err : new Error(String(err)),
          });
        }
      }
    }

    return delivered;
  }

  /**
   * Synchronously delivers `payload` to every entity listening to `eventName`.
   * Handler errors are caught and isolated per handler.
   *
   * @param {string} eventName
   * @param {unknown} [payload]
   * @returns {number} Total number of handlers invoked.
   */
  function broadcast(eventName, payload) {
    if (typeof eventName !== 'string') return 0;
    const byEntity = listenersByEvent.get(eventName);
    if (!byEntity || byEntity.size === 0) return 0;

    const entries = [];
    for (const [entityId, handlers] of byEntity.entries()) {
      if (handlers.size > 0) {
        entries.push([entityId, Array.from(handlers)]);
      }
    }

    let delivered = 0;
    for (let i = 0; i < entries.length; i += 1) {
      const [entityId, snapshot] = entries[i];
      const meta = Object.freeze({ targetId: entityId, eventName, broadcast: true });
      for (let j = 0; j < snapshot.length; j += 1) {
        delivered += 1;
        try {
          snapshot[j](payload, meta);
        } catch (err) {
          if (onError) {
            onError({
              entityId,
              eventName,
              error: err instanceof Error ? err : new Error(String(err)),
            });
          }
        }
      }
    }

    return delivered;
  }

  /**
   * Finds the first entity whose `name` (or fallback `id` when `name` is unset)
   * matches `name`.
   *
   * @param {string} name
   * @returns {string | null}
   */
  function findEntityByName(name) {
    if (typeof name !== 'string' || name.length === 0) return null;
    for (let i = 0; i < specEntities.length; i += 1) {
      const ent = specEntities[i];
      if (!ent || typeof ent.id !== 'string') continue;
      const resolvedName = (typeof ent.name === 'string' && ent.name.length > 0) ? ent.name : ent.id;
      if (resolvedName === name) return ent.id;
    }
    return null;
  }

  /**
   * Returns all entity IDs in `worldSpec` that match the given `tag`.
   *
   * @param {string} tag
   * @returns {string[]}
   */
  function findEntitiesByTag(tag) {
    if (typeof tag !== 'string' || tag.length === 0) return [];
    const matched = [];
    for (let i = 0; i < specEntities.length; i += 1) {
      const ent = specEntities[i];
      if (!ent || typeof ent.id !== 'string') continue;
      if (entityHasTag(ent, tag)) {
        matched.push(ent.id);
      }
    }
    return matched;
  }

  /**
   * Computes Euclidean distance between two entities' world positions.
   * Returns `Infinity` if either entity is missing.
   *
   * @param {string} idA
   * @param {string} idB
   * @returns {number}
   */
  function getDistance(idA, idB) {
    const posA = resolveWorldPosition(scene, entityById, idA);
    const posB = resolveWorldPosition(scene, entityById, idB);
    if (!posA || !posB) return Infinity;
    return Math.hypot(posA[0] - posB[0], posA[1] - posB[1], posA[2] - posB[2]);
  }

  /**
   * Returns all other entities within `radius` of `originId`, optionally
   * filtered by `tag`, sorted closest-first with deterministic ID tie-breaking.
   *
   * @param {string} originId
   * @param {number} radius
   * @param {{ tag?: string }} [filter]
   * @returns {Array<{ id: string, distance: number }>}
   */
  function getNearbyEntities(originId, radius, { tag } = {}) {
    if (typeof originId !== 'string' || originId.length === 0) return [];
    if (!Number.isFinite(radius) || radius < 0) return [];

    const originPos = resolveWorldPosition(scene, entityById, originId);
    if (!originPos) return [];

    const hasTagFilter = typeof tag === 'string' && tag.length > 0;
    const candidateIds = hasTagFilter
      ? findEntitiesByTag(tag)
      : (scene && Array.isArray(scene.ids)
        ? scene.ids
        : specEntities.map((e) => e && e.id).filter((id) => typeof id === 'string'));

    const results = [];
    for (let i = 0; i < candidateIds.length; i += 1) {
      const candidateId = candidateIds[i];
      if (!candidateId || candidateId === originId) continue;
      const pos = resolveWorldPosition(scene, entityById, candidateId);
      if (!pos) continue;
      const distance = Math.hypot(
        pos[0] - originPos[0],
        pos[1] - originPos[1],
        pos[2] - originPos[2],
      );
      if (distance <= radius) {
        results.push({ id: candidateId, distance });
      }
    }

    results.sort((a, b) => {
      if (a.distance !== b.distance) return a.distance - b.distance;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });

    return results;
  }

  /**
   * Removes all registered message listeners (called cleanly on Play-mode Stop).
   */
  function clear() {
    listenersByEvent.clear();
  }

  return Object.freeze({
    onMessage,
    sendMessage,
    broadcast,
    findEntityByName,
    findEntitiesByTag,
    getDistance,
    getNearbyEntities,
    clear,
  });
}
